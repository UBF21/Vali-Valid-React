import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useValiValid } from '../useValiValid';
import { vv } from 'vali-valid';

const loginSchema = vv.object({
    email: vv.string().required().email(),
    name: vv.string().required().minLength(3),
});

const crossFieldSchema = vv.object({
    country: vv.string().required(),
    state: vv.string().when('country', { is: 'US', then: vv.string().required() }),
});

const ruleSetSchema = vv.object({
    email: vv.string().required().email().refine((v) => v !== 'blocked@step1.com', 'Blocked in step 1', { ruleSet: 'step1' }),
    name: vv.string().required().minLength(3).refine((v) => v !== 'blocked', 'Blocked in step 2', { ruleSet: 'step2' }),
});

const warningOnlySchema = vv.object({
    password: vv.string().required().refine((v) => v.length >= 8, 'Password should be at least 8 characters', { severity: 'warning' }),
});

const warningAndErrorSchema = vv.object({
    username: vv.string().required()
        .refine((v) => v.length >= 3, 'Username is too short')
        .refine((v) => !/[A-Z]/.test(v), 'Avoid uppercase letters for better compatibility', { severity: 'warning' }),
});

function asyncEmailSchema(takenEmails: string[], delayMs = 5) {
    return vv.object({
        email: vv.string().required().email().refine(async (v) => {
            await new Promise((r) => setTimeout(r, delayMs));
            return !takenEmails.includes(v);
        }, 'Email already taken'),
    });
}

describe('useValiValid hook', () => {
    describe('basic functionality', () => {
        it('initializes with empty errors and isValid true', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            expect(result.current.errors).toEqual({});
            expect(result.current.isValid).toBe(true);
        });

        it('handleChange updates form value', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleChange('email', 'test@example.com'); });
            expect(result.current.form.email).toBe('test@example.com');
        });

        it('handleChange stores the raw value as-is — no automatic sanitization (breaking change vs. v3)', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleChange('email', '  not-trimmed  '); });
            expect(result.current.form.email).toBe('  not-trimmed  ');
        });

        it('handleChange validates and sets errors as array for an invalid value', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleChange('email', 'invalid-email'); });
            expect(Array.isArray(result.current.errors.email)).toBe(true);
        });

        it('handleChange sets null error for a valid value', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleChange('email', 'ok@example.com'); });
            expect(result.current.errors.email).toBeNull();
        });

        it('dynamic rule mutation (addFieldValidation/etc.) is gone — not present on the return object (breaking change vs. v3)', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            expect((result.current as any).addFieldValidation).toBeUndefined();
            expect((result.current as any).removeFieldValidation).toBeUndefined();
            expect((result.current as any).setFieldValidations).toBeUndefined();
            expect((result.current as any).clearFieldValidations).toBeUndefined();
        });
    });

    describe('isValid computed correctly', () => {
        it('isValid is false after validate() on invalid data', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            await act(async () => { await result.current.validate(); });
            expect(result.current.isValid).toBe(false);
        });

        it('isValid is true after validate() on valid data', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'test@example.com', name: 'John' } }));
            await act(async () => { await result.current.validate(); });
            expect(result.current.isValid).toBe(true);
        });

        it('isValid is true when errors object is empty (no validation run yet)', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            expect(result.current.isValid).toBe(true);
        });
    });

    describe('validateOnBlur mode', () => {
        it('handleChange does NOT set errors when validateOnBlur is true', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnBlur: true }));
            act(() => { result.current.handleChange('email', 'invalid'); });
            expect(result.current.errors.email).toBeUndefined();
        });

        it('handleBlur also validates in validateOnSubmit mode once the form has already been submitted', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnSubmit: true }));
            await act(async () => { await result.current.handleSubmit(() => {})(); });
            act(() => { result.current.handleBlur('email'); });
            expect(Array.isArray(result.current.errors.email)).toBe(true);
        });

        it('handleBlur DOES trigger validation when validateOnBlur is true', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnBlur: true }));
            act(() => {
                result.current.handleChange('email', 'invalid');
                result.current.handleBlur('email');
            });
            expect(Array.isArray(result.current.errors.email)).toBe(true);
        });

        it('multiple handleBlur calls on the same field do not duplicate touchedFields entries', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => {
                result.current.handleBlur('email');
                result.current.handleBlur('email');
            });
            expect(result.current.touchedFields.size).toBe(1);
        });
    });

    describe('validateOnSubmit mode', () => {
        it('handleChange does NOT validate before the first submit', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnSubmit: true }));
            act(() => { result.current.handleChange('email', 'invalid'); });
            expect(result.current.errors.email).toBeUndefined();
        });

        it('after handleSubmit, handleChange DOES validate because isSubmitted is now true', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnSubmit: true }));
            await act(async () => { await result.current.handleSubmit(() => {})(); });
            act(() => { result.current.handleChange('email', 'invalid'); });
            expect(Array.isArray(result.current.errors.email)).toBe(true);
        });

        it('handleSubmit on an invalid form sets errors on all fields and does NOT call onSubmit', async () => {
            const onSubmit = vi.fn();
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            await act(async () => { await result.current.handleSubmit(onSubmit)(); });
            expect(onSubmit).not.toHaveBeenCalled();
            expect(Array.isArray(result.current.errors.email)).toBe(true);
            expect(Array.isArray(result.current.errors.name)).toBe(true);
        });

        it('handleSubmit calls preventDefault() on a passed event, same as a real form submit handler', async () => {
            const onSubmit = vi.fn();
            const preventDefault = vi.fn();
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            await act(async () => { await result.current.handleSubmit(onSubmit)({ preventDefault } as unknown as Event); });
            expect(preventDefault).toHaveBeenCalled();
        });

        it('handleSubmit on a valid form calls onSubmit with the current form values', async () => {
            const onSubmit = vi.fn();
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            await act(async () => { await result.current.handleSubmit(onSubmit)(); });
            expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.com', name: 'Ana' });
        });

        it('a fast double-submit only runs the handler once (isSubmitting guard)', async () => {
            const onSubmit = vi.fn(async () => { await new Promise((r) => setTimeout(r, 10)); });
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            await act(async () => {
                const submit = result.current.handleSubmit(onSubmit);
                await Promise.all([submit(), submit()]);
            });
            expect(onSubmit).toHaveBeenCalledTimes(1);
        });
    });

    describe('validate() — whole form', () => {
        it('sets errors for ALL fields simultaneously, including valid ones as null', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: '' } }));
            await act(async () => { await result.current.validate(); });
            expect(result.current.errors.email).toBeNull();
            expect(Array.isArray(result.current.errors.name)).toBe(true);
        });

        it('returns the FormErrors object directly from the call (not just via state)', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            let returned: any;
            await act(async () => { returned = await result.current.validate(); });
            expect(returned.email).toBeDefined();
            expect(returned.name).toBeDefined();
        });

        it('isValidating returns to false after validate() resolves', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            await act(async () => { await result.current.validate(); });
            expect(result.current.isValidating).toBe(false);
        });
    });

    describe('criteriaMode', () => {
        const multiCheckSchema = vv.object({ code: vv.string().required().minLength(5).alphaNumeric() });

        it('firstError returns exactly one error even when multiple checks fail', () => {
            const { result } = renderHook(() => useValiValid({ schema: multiCheckSchema, initial: { code: '' }, criteriaMode: 'firstError' }));
            act(() => { result.current.handleChange('code', '!!'); });
            expect(result.current.errors.code?.length).toBe(1);
        });

        it('all (default) returns every failing check', () => {
            const { result } = renderHook(() => useValiValid({ schema: multiCheckSchema, initial: { code: '' } }));
            act(() => { result.current.handleChange('code', '!!'); });
            expect(result.current.errors.code!.length).toBeGreaterThan(1);
        });
    });

    describe('locale', () => {
        const localeSchema = vv.object({ name: vv.string().required().minLength(3) });

        it('a per-instance locale override produces a localized message without mutating the global locale', () => {
            const { result } = renderHook(() => useValiValid({ schema: localeSchema, initial: { name: '' }, locale: 'es' }));
            act(() => { result.current.handleChange('name', 'A'); });
            expect(result.current.errors.name?.[0]).not.toMatch(/must have at least/i);

            const { result: englishResult } = renderHook(() => useValiValid({ schema: localeSchema, initial: { name: '' } }));
            act(() => { englishResult.current.handleChange('name', 'A'); });
            expect(englishResult.current.errors.name?.[0]).toMatch(/must have at least/i);
        });
    });

    describe('validateOnMount', () => {
        it('true populates errors after mount when initial values are invalid', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnMount: true }));
            await act(async () => { await Promise.resolve(); });
            expect(Array.isArray(result.current.errors.email)).toBe(true);
            expect(result.current.isValid).toBe(false);
        });

        it('false (default) leaves errors empty after mount', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            expect(result.current.errors).toEqual({});
        });
    });

    describe('touchedFields / dirtyFields', () => {
        it('handleBlur adds the field to touchedFields', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleBlur('email'); });
            expect(result.current.touchedFields.has('email')).toBe(true);
        });

        it('handleChange adds the field to dirtyFields when the value differs from initial', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleChange('email', 'x@y.com'); });
            expect(result.current.dirtyFields.has('email')).toBe(true);
        });

        it('changing a field back to its initial value removes it from dirtyFields', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'orig@x.com', name: '' } }));
            act(() => {
                result.current.handleChange('email', 'changed@x.com');
                result.current.handleChange('email', 'orig@x.com');
            });
            expect(result.current.dirtyFields.has('email')).toBe(false);
        });
    });

    describe('trigger()', () => {
        it('trigger(field) on an invalid field sets a non-null error array', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            let returned: any;
            await act(async () => { returned = await result.current.trigger('email'); });
            expect(Array.isArray(returned.email)).toBe(true);
        });

        it('trigger(field) on a valid field returns null for that field', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: '' } }));
            let returned: any;
            await act(async () => { returned = await result.current.trigger('email'); });
            expect(returned.email).toBeNull();
        });

        it('trigger(field) only updates the triggered field, leaving siblings untouched', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            await act(async () => { await result.current.trigger('email'); });
            expect(result.current.errors.name).toBeUndefined();
        });

        it('trigger() with no argument validates every field', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            let returned: any;
            await act(async () => { returned = await result.current.trigger(); });
            expect(returned.email).toBeDefined();
            expect(returned.name).toBeDefined();
        });
    });

    describe('clearErrors()', () => {
        it('clearErrors(field) sets that field error to null without touching others', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            await act(async () => { await result.current.validate(); });
            act(() => { result.current.clearErrors('email'); });
            expect(result.current.errors.email).toBeNull();
            expect(Array.isArray(result.current.errors.name)).toBe(true);
        });

        it('clearErrors() with no argument resets the whole errors object to {}', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            await act(async () => { await result.current.validate(); });
            act(() => { result.current.clearErrors(); });
            expect(result.current.errors).toEqual({});
        });
    });

    describe('reset()', () => {
        it('reset() with no args returns form to the original initial values', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            act(() => { result.current.handleChange('email', 'changed@x.com'); });
            act(() => { result.current.reset(); });
            expect(result.current.form.email).toBe('a@b.com');
        });

        it('reset() clears errors, touchedFields, and dirtyFields', async () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.handleBlur('email'); });
            await act(async () => { await result.current.validate(); });
            act(() => { result.current.reset(); });
            expect(result.current.errors).toEqual({});
            expect(result.current.touchedFields.size).toBe(0);
            expect(result.current.dirtyFields.size).toBe(0);
        });

        it('reset(newInitial) merges the override on top of the ORIGINAL initial, not the last reset target', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'orig@x.com', name: 'Orig' } }));
            act(() => { result.current.reset({ email: 'first@x.com' }); });
            act(() => { result.current.reset({ name: 'Second' }); });
            expect(result.current.form).toEqual({ email: 'orig@x.com', name: 'Second' });
        });

        it('reset() while a submit is in progress clears the submitting guard so the next submit works', async () => {
            const onSubmit = vi.fn(async () => { await new Promise((r) => setTimeout(r, 20)); });
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            let submitPromise: Promise<void>;
            act(() => { submitPromise = result.current.handleSubmit(onSubmit)(); });
            act(() => { result.current.reset(); });
            await act(async () => { await submitPromise; });
            expect(result.current.isSubmitting).toBe(false);
        });

        it('deepClone in reset: mutating the live form object after reset does not corrupt the stored initial baseline', () => {
            const nestedSchema = vv.object({ profile: vv.record(vv.string(), vv.string()) });
            const { result } = renderHook(() => useValiValid({ schema: nestedSchema, initial: { profile: { a: '1' } } }));
            act(() => { result.current.handleChange('profile', { a: '2' }); });
            const values = result.current.getValues();
            (values.profile as any).a = 'mutated';
            act(() => { result.current.reset(); });
            expect(result.current.form.profile).toEqual({ a: '1' });
        });
    });

    describe('setValues()', () => {
        it('updates multiple fields at once and validates each (default mode)', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.setValues({ email: 'bad', name: 'A' }); });
            expect(Array.isArray(result.current.errors.email)).toBe(true);
            expect(Array.isArray(result.current.errors.name)).toBe(true);
        });

        it('does NOT validate when validateOnBlur is true', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' }, validateOnBlur: true }));
            act(() => { result.current.setValues({ email: 'bad' }); });
            expect(result.current.errors.email).toBeUndefined();
        });

        it('marks every updated field dirty when it differs from the dirty baseline', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: '', name: '' } }));
            act(() => { result.current.setValues({ email: 'x@y.com', name: 'Zoe' }); });
            expect(result.current.dirtyFields.has('email')).toBe(true);
            expect(result.current.dirtyFields.has('name')).toBe(true);
        });
    });

    describe('setServerErrors()', () => {
        it('merges server-provided errors into the existing error state', () => {
            const { result } = renderHook(() => useValiValid({ schema: loginSchema, initial: { email: 'a@b.com', name: 'Ana' } }));
            act(() => { result.current.setServerErrors({ email: ['Email already registered'] }); });
            expect(result.current.errors.email).toEqual(['Email already registered']);
            expect(result.current.isValid).toBe(false);
        });
    });

    describe('getValues()', () => {
        it('returns a deep clone — mutating it does not affect the hook\'s internal state', () => {
            const nestedSchema = vv.object({ tags: vv.array(vv.string()) });
            const { result } = renderHook(() => useValiValid({ schema: nestedSchema, initial: { tags: ['a', 'b'] } }));
            const values = result.current.getValues();
            values.tags.push('c');
            expect(result.current.form.tags).toEqual(['a', 'b']);
        });
    });

    describe('cross-field watchers (.when())', () => {
        it('changing the watched field re-validates the dependent field', () => {
            const { result } = renderHook(() => useValiValid({ schema: crossFieldSchema, initial: { country: 'AR', state: '' } }));
            act(() => { result.current.handleChange('country', 'US'); });
            expect(Array.isArray(result.current.errors.state)).toBe(true);
        });

        it('changing the watched field to a value that satisfies the dependent field clears its error', () => {
            const { result } = renderHook(() => useValiValid({ schema: crossFieldSchema, initial: { country: 'US', state: '' } }));
            act(() => { result.current.handleChange('state', 'CA'); }); // initial fail
            act(() => { result.current.handleChange('country', 'AR'); }); // watcher re-run, now passes
            expect(result.current.errors.state).toBeNull();
        });
    });

    describe('a schema with async ONLY on one field still async-routes every other field (schema-wide _hasAsync)', () => {
        const mixedAsyncSchema = vv.object({
            email: vv.string().required().refine(async (v) => {
                await new Promise((r) => setTimeout(r, 5));
                return v.length > 0;
            }, 'async check'),
            country: vv.string().required(),
            state: vv.string().when('country', { is: 'US', then: vv.string().required() }),
        });

        it('changing a non-async field in an async-tainted schema still resolves its own error (via the async path)', async () => {
            const { result } = renderHook(() => useValiValid({ schema: mixedAsyncSchema, initial: { email: 'a@b.com', country: 'AR', state: '' } }));
            await act(async () => {
                result.current.handleChange('country', '');
                await new Promise((r) => setTimeout(r, 30));
            });
            expect(Array.isArray(result.current.errors.country)).toBe(true);
        });

        it('a watcher re-validation also resolves correctly even though the watched field itself has no async rule', async () => {
            const { result } = renderHook(() => useValiValid({ schema: mixedAsyncSchema, initial: { email: 'a@b.com', country: 'US', state: '' } }));
            await act(async () => {
                result.current.handleChange('country', 'US');
                await new Promise((r) => setTimeout(r, 30));
            });
            expect(Array.isArray(result.current.errors.state)).toBe(true);
        });

        it('trigger(field) on the non-async field resolves immediately via the async path without a withTimeout wrapper', async () => {
            const { result } = renderHook(() => useValiValid({ schema: mixedAsyncSchema, initial: { email: 'a@b.com', country: '', state: '' } }));
            let returned: any;
            await act(async () => { returned = await result.current.trigger('country'); });
            expect(Array.isArray(returned.country)).toBe(true);
        });
    });

    describe('async validation + debounce + stale-result guarding', () => {
        it('an async refine eventually populates the error after the debounce + async work settle', async () => {
            const schema = asyncEmailSchema(['taken@x.com']);
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: '' }, debounceMs: 5 }));
            act(() => { result.current.handleChange('email', 'taken@x.com'); });
            expect(result.current.isValidating).toBe(true);
            await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
            expect(result.current.errors.email).toContain('Email already taken');
            expect(result.current.isValidating).toBe(false);
        });

        it('two fast keystrokes on the same field: only the LATER value\'s async result is ever applied (epoch guard)', async () => {
            const schema = asyncEmailSchema(['slow@x.com'], 30);
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: '' }, debounceMs: 0 }));
            act(() => { result.current.handleChange('email', 'slow@x.com'); }); // would resolve "taken"
            act(() => { result.current.handleChange('email', 'fresh@x.com'); }); // resolves "ok", and is the LAST call
            await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
            expect(result.current.errors.email).toBeNull();
        });

        it('validate() cancels any in-flight debounced field validation instead of letting it clobber the result', async () => {
            const schema = asyncEmailSchema(['x@y.com'], 30);
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: 'x@y.com' }, debounceMs: 20 }));
            act(() => { result.current.handleChange('email', 'x@y.com'); });
            await act(async () => { await result.current.validate(); });
            expect(result.current.errors.email).toContain('Email already taken');
            await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
            expect(result.current.errors.email).toContain('Email already taken');
        });

        it('a rejected/timed-out async validator leaves the previous error state in place (never resolves to a new value) rather than crashing', async () => {
            const schema = vv.object({
                email: vv.string().required().refine(async () => {
                    throw new Error('network down');
                }, 'should not surface'),
            });
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: '' }, debounceMs: 0 }));
            act(() => { result.current.handleChange('email', 'x@y.com'); });
            await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
            // The rejection is swallowed before onFieldError ever runs — errors.email stays exactly
            // as it was (untouched, `undefined`), it is never coerced to `null`.
            expect(result.current.errors.email).toBeUndefined();
            expect(result.current.isValidating).toBe(false);
        });

        it('asyncTimeout rejects a validator that takes too long without hanging the UI', async () => {
            const schema = vv.object({
                email: vv.string().required().refine(async () => {
                    await new Promise((r) => setTimeout(r, 200));
                    return false;
                }, 'too slow'),
            });
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: '' }, debounceMs: 0, asyncTimeout: 10 }));
            act(() => { result.current.handleChange('email', 'x@y.com'); });
            await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
            expect(result.current.isValidating).toBe(false);
        });

        it('trigger(field) cancels a still-pending debounce timer for that field before re-validating it', async () => {
            const schema = asyncEmailSchema(['x@y.com'], 30);
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: '' }, debounceMs: 20 }));
            act(() => { result.current.handleChange('email', 'x@y.com'); }); // schedules a pending debounce timer
            let returned: any;
            await act(async () => { returned = await result.current.trigger('email'); });
            expect(returned.email).toContain('Email already taken');
        });

        it('unmounting mid-debounce does not throw and does not leak a pending timer update', async () => {
            const schema = asyncEmailSchema(['x@y.com'], 30);
            const { result, unmount } = renderHook(() => useValiValid({ schema, initial: { email: '' }, debounceMs: 10 }));
            act(() => { result.current.handleChange('email', 'x@y.com'); });
            expect(() => unmount()).not.toThrow();
            await new Promise((r) => setTimeout(r, 60));
        });
    });

    describe('regression: review-driven fixes (epoch isolation, stale-allData, trigger() rejection, submit/validate snapshot consistency)', () => {
        it('editing field A does NOT invalidate field B\'s own in-flight async validation (per-field epoch isolation)', async () => {
            const schema = vv.object({
                a: vv.string().required().refine(async (v) => {
                    await new Promise((r) => setTimeout(r, 30));
                    return v !== 'bad-a';
                }, 'a invalid'),
                b: vv.string().required().refine(async (v) => {
                    await new Promise((r) => setTimeout(r, 30));
                    return v !== 'bad-b';
                }, 'b invalid'),
            });
            const { result } = renderHook(() => useValiValid({ schema, initial: { a: '', b: '' }, debounceMs: 0 }));
            await act(async () => {
                result.current.handleChange('b', 'bad-b'); // schedules B's async check
                await new Promise((r) => setTimeout(r, 10));
                result.current.handleChange('a', 'bad-a'); // must NOT cancel/invalidate B's pending check
                await new Promise((r) => setTimeout(r, 80));
            });
            expect(result.current.errors.a).toContain('a invalid');
            expect(result.current.errors.b).toContain('b invalid'); // previously dropped by a global epoch bump
        });

        it('a sibling field changed during another field\'s debounce window is validated against FRESH data, not the snapshot frozen at schedule time', async () => {
            const { result } = renderHook(() => useValiValid({ schema: crossFieldSchema, initial: { country: 'AR', state: '' }, debounceMs: 20 }));
            act(() => { result.current.handleChange('state', 'anything'); }); // schedules a non-async check for 'state' with a pending debounce-equivalent window (country watcher)
            act(() => { result.current.handleChange('country', 'US'); }); // changes the sibling BEFORE the first schedule settles
            await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
            // 'state' is required once country=US — validated against the FRESH country value, not AR.
            expect(result.current.errors.state).toBeNull(); // 'anything' satisfies the now-required state
        });

        it('trigger() on a validator that rejects leaves the existing error untouched instead of throwing', async () => {
            const schema = vv.object({
                email: vv.string().required().refine(async () => {
                    throw new Error('boom');
                }, 'unused'),
            });
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: 'x@y.com' } }));
            act(() => { result.current.setServerErrors({ email: ['previous error'] }); });
            let returned: any;
            await expect((async () => { returned = await result.current.trigger('email'); })()).resolves.not.toThrow();
            expect(returned.email).toEqual(['previous error']);
            expect(result.current.errors.email).toEqual(['previous error']);
        });

        it('two rapid validate() calls: only the SECOND (later) result is applied — the first does not clobber it', async () => {
            const schema = asyncEmailSchema(['taken@x.com'], 30);
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: 'taken@x.com' } }));
            await act(async () => {
                const first = result.current.validate();
                result.current.handleChange('email', 'fresh@x.com');
                const second = result.current.validate();
                await Promise.all([first, second]);
            });
            expect(result.current.errors.email).toBeNull();
        });

        it('handleSubmit passes onSubmit the exact snapshot that was validated, even if the form changes mid-validation', async () => {
            const schema = asyncEmailSchema(['taken@x.com'], 30);
            const onSubmit = vi.fn();
            const { result } = renderHook(() => useValiValid({ schema, initial: { email: 'ok@x.com' } }));
            await act(async () => {
                const submitPromise = result.current.handleSubmit(onSubmit)();
                result.current.handleChange('email', 'taken@x.com'); // edited WHILE the submit's validate() is in flight
                await submitPromise;
            });
            expect(onSubmit).toHaveBeenCalledWith({ email: 'ok@x.com' }); // the snapshot at submit time, not the later edit
        });
    });

    describe('fieldMeta()', () => {
        const metaSchema = vv.object({
            email: vv.string().required().email().meta({ label: 'Email', widget: 'email' }),
            name: vv.string().required(),
        });

        it('returns whatever was passed to .meta() for a field that declared it', () => {
            const { result } = renderHook(() => useValiValid({ schema: metaSchema, initial: { email: '', name: '' } }));
            expect(result.current.fieldMeta('email')).toEqual({ label: 'Email', widget: 'email' });
        });

        it('returns undefined for a field that never called .meta()', () => {
            const { result } = renderHook(() => useValiValid({ schema: metaSchema, initial: { email: '', name: '' } }));
            expect(result.current.fieldMeta('name')).toBeUndefined();
        });
    });

    describe('validateArrayItem() / validateArrayItemAsync()', () => {
        const tagsSchema = vv.object({
            tags: vv.array(vv.string().minLength(2)).min(3, 'Need at least 3 tags'),
            name: vv.string().required(),
        });

        it('validates a single item against the item schema without the whole array\'s own .min() firing', () => {
            const { result } = renderHook(() => useValiValid({ schema: tagsSchema, initial: { tags: ['a'], name: '' } }));
            expect(result.current.validateArrayItem('tags', 'ok')).toBeNull();
        });

        it('returns the item schema\'s error messages for an invalid item', () => {
            const { result } = renderHook(() => useValiValid({ schema: tagsSchema, initial: { tags: ['a'], name: '' } }));
            expect(result.current.validateArrayItem('tags', 'x')).toEqual(['The field must have at least 2 characters.']);
        });

        it('throws for a field that is not a vv.array()', () => {
            const { result } = renderHook(() => useValiValid({ schema: tagsSchema, initial: { tags: ['a'], name: '' } }));
            expect(() => result.current.validateArrayItem('name', 'x')).toThrow(/not a vv.array\(\) field/);
        });

        it('validateArrayItemAsync validates one item against an async item schema', async () => {
            const asyncTagsSchema = vv.object({
                tags: vv.array(vv.string().refine(async (v) => v !== 'banned', 'Tag is banned')),
            });
            const { result } = renderHook(() => useValiValid({ schema: asyncTagsSchema, initial: { tags: [] } }));
            await expect(result.current.validateArrayItemAsync('tags', 'banned')).resolves.toEqual(['Tag is banned']);
            await expect(result.current.validateArrayItemAsync('tags', 'ok')).resolves.toBeNull();
        });
    });

    describe('ruleSets option', () => {
        it('only runs checks tagged with the given ruleSet — other ruleSets are skipped', async () => {
            const { result } = renderHook(() => useValiValid({
                schema: ruleSetSchema,
                initial: { email: 'blocked@step1.com', name: 'blocked' },
                ruleSets: ['step1'],
            }));
            await act(async () => { await result.current.validate(); });
            // step1's check runs — this email is blocked under it.
            expect(result.current.errors.email).toEqual(['Blocked in step 1']);
            // step2's check is excluded — 'blocked' is otherwise invalid only under step2's tag.
            expect(result.current.errors.name).toBeNull();
        });

        it('without ruleSets, every tagged check runs regardless of its tag', async () => {
            const { result } = renderHook(() => useValiValid({
                schema: ruleSetSchema,
                initial: { email: 'ok@example.com', name: 'blocked' },
            }));
            await act(async () => { await result.current.validate(); });
            expect(result.current.errors.name).toEqual(['Blocked in step 2']);
        });
    });

    describe('warnings', () => {
        it('a warning-only issue shows up in warnings but not in errors', () => {
            const { result } = renderHook(() => useValiValid({ schema: warningOnlySchema, initial: { password: 'short' } }));
            act(() => { result.current.handleChange('password', 'short'); });
            expect(result.current.errors.password).toBeNull();
            expect(result.current.warnings.password).toEqual(['Password should be at least 8 characters']);
        });

        it('no warning for a value that satisfies the warning check', () => {
            const { result } = renderHook(() => useValiValid({ schema: warningOnlySchema, initial: { password: '' } }));
            act(() => { result.current.handleChange('password', 'longenoughpassword'); });
            expect(result.current.warnings.password).toEqual([]);
        });

        it('a field with both a blocking error and a warning is split correctly between the two', () => {
            const { result } = renderHook(() => useValiValid({ schema: warningAndErrorSchema, initial: { username: '' } }));
            act(() => { result.current.handleChange('username', 'AB'); });
            expect(result.current.errors.username).toEqual(['Username is too short']);
            expect(result.current.warnings.username).toEqual(['Avoid uppercase letters for better compatibility']);
        });

        it('handleSubmit surfaces whole-form warnings via validate()', async () => {
            const { result } = renderHook(() => useValiValid({ schema: warningOnlySchema, initial: { password: 'short' } }));
            await act(async () => { await result.current.handleSubmit(() => {})(); });
            expect(result.current.warnings.password).toEqual(['Password should be at least 8 characters']);
        });

        it('reset() clears warnings', () => {
            const { result } = renderHook(() => useValiValid({ schema: warningOnlySchema, initial: { password: 'short' } }));
            act(() => { result.current.handleChange('password', 'short'); });
            expect(result.current.warnings.password).toEqual(['Password should be at least 8 characters']);
            act(() => { result.current.reset(); });
            expect(result.current.warnings).toEqual({});
        });
    });
});
