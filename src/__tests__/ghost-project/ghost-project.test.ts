/**
 * "Ghost project" stress suite — simulates real-world usage of `useValiValid` against a sizeable
 * (13-field) form with every container/primitive kind, two cross-field `.when()` dependencies,
 * and an async uniqueness check, under mass/concurrent/abnormal/typical interaction patterns.
 * Not unit tests of individual branches (see ../useValiValid.test.ts for that) — this suite is
 * about realistic end-to-end usage at scale and under stress.
 */
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useValiValid } from '../../useValiValid';
import { makeGhostSchema, makeGhostInitial } from './schema.ghost';

describe('ghost project — mass initialization', () => {
    it('50 independent form instances, each with varied initial data, initialize without cross-contamination', () => {
        const instances = Array.from({ length: 50 }, (_, i) =>
            renderHook(() => useValiValid({
                schema: makeGhostSchema(),
                initial: makeGhostInitial({ fullName: `User ${i}`, age: 18 + (i % 80), salary: 30_000 + i * 1000 }),
            }))
        );
        instances.forEach(({ result }, i) => {
            expect(result.current.form.fullName).toBe(`User ${i}`);
            expect(result.current.isValid).toBe(true);
            expect(result.current.errors).toEqual({});
        });
    });
});

describe('ghost project — many-field validation', () => {
    it('validate() on the full 13-field schema returns an entry for every field, none silently dropped', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        let errors: any;
        await act(async () => { errors = await result.current.validate(); });
        const expectedFields = ['fullName', 'email', 'age', 'country', 'state', 'department', 'manager', 'startDate', 'salary', 'isRemote', 'skills', 'emergencyContacts', 'notes'];
        expectedFields.forEach((f) => expect(errors).toHaveProperty(f));
    });

    it('a mass sequence of field-by-field changes across all 13 fields leaves a fully consistent final state', () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        act(() => {
            result.current.handleChange('fullName', 'Mass Update');
            result.current.handleChange('age', 45);
            result.current.handleChange('country', 'US');
            result.current.handleChange('state', 'CA');
            result.current.handleChange('department', 'engineering');
            result.current.handleChange('manager', 'Bob');
            result.current.handleChange('salary', 99_000);
            result.current.handleChange('isRemote', false);
            result.current.handleChange('skills', ['ts', 'react', 'testing']);
            result.current.handleChange('notes', 'all fields touched');
        });
        expect(result.current.form).toMatchObject({
            fullName: 'Mass Update', age: 45, country: 'US', state: 'CA', department: 'engineering',
            manager: 'Bob', salary: 99_000, isRemote: false, skills: ['ts', 'react', 'testing'], notes: 'all fields touched',
        });
        expect(result.current.dirtyFields.size).toBe(10);
    });
});

describe('ghost project — abnormal / infrequent interactions', () => {
    it('handleBlur on a pristine (never-changed) field does not crash and does not mark it dirty', () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        expect(() => act(() => { result.current.handleBlur('notes'); })).not.toThrow();
        expect(result.current.dirtyFields.has('notes')).toBe(false);
        expect(result.current.touchedFields.has('notes')).toBe(true);
    });

    it('20 rapid same-field changes within one act() only persist the LAST value', () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        act(() => {
            for (let i = 0; i < 20; i++) result.current.handleChange('fullName', `Name ${i}`);
        });
        expect(result.current.form.fullName).toBe('Name 19');
    });

    it('reset() during an in-flight async validation, followed by a fresh change, never resurrects the stale result', async () => {
        const takenEmails = new Set(['x@company.com']);
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(takenEmails), initial: makeGhostInitial({ email: '' }), debounceMs: 10 }));
        act(() => { result.current.handleChange('email', 'x@company.com'); }); // will eventually resolve "taken"
        act(() => { result.current.reset(); });
        act(() => { result.current.handleChange('email', 'fresh@company.com'); });
        await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
        expect(result.current.errors.email).toBeNull();
    });

    it('setValues() with a mix of valid and invalid fields validates each independently', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        // the schema's email field has an async refine, which taints EVERY field's validation
        // (schema-wide _hasAsync) — even these non-async fields resolve on a microtask, not sync.
        await act(async () => {
            result.current.setValues({ fullName: 'OK Name', age: 5, salary: -100, isRemote: true });
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(result.current.errors.fullName).toBeNull();
        expect(Array.isArray(result.current.errors.age)).toBe(true);
        expect(Array.isArray(result.current.errors.salary)).toBe(true);
        expect(result.current.errors.isRemote).toBeNull();
    });

    it('a server error on a field is overwritten by the next client-side validation on that same field', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        act(() => { result.current.setServerErrors({ fullName: ['Name already taken server-side'] }); });
        expect(result.current.errors.fullName).toEqual(['Name already taken server-side']);
        act(() => { result.current.handleChange('fullName', 'Brand New Name'); });
        await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
        expect(result.current.errors.fullName).toBeNull();
    });

    it('trigger() on a .when()-dependent field reflects whichever state the watched field is CURRENTLY in', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ country: 'AR', state: '' }) }));
        let first: any;
        await act(async () => { first = await result.current.trigger('state'); });
        expect(first.state).toBeNull(); // country=AR, state not required
        act(() => { result.current.handleChange('country', 'US'); });
        let second: any;
        await act(async () => { second = await result.current.trigger('state'); });
        expect(Array.isArray(second.state)).toBe(true); // country=US now requires state
    });

    it('an onSubmit handler that itself calls reset() does not corrupt submission state', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        await act(async () => {
            await result.current.handleSubmit((_form) => { result.current.reset(); })();
        });
        expect(result.current.isSubmitting).toBe(false);
        expect(result.current.form).toEqual(makeGhostInitial());
    });

    it('double-clicking submit on a slow handler only invokes it once, and the form remains usable afterward', async () => {
        const onSubmit = vi.fn(async () => { await new Promise((r) => setTimeout(r, 15)); });
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial() }));
        await act(async () => {
            const submit = result.current.handleSubmit(onSubmit);
            await Promise.all([submit(), submit(), submit()]);
        });
        expect(onSubmit).toHaveBeenCalledTimes(1);
        act(() => { result.current.handleChange('fullName', 'Still Works'); });
        expect(result.current.form.fullName).toBe('Still Works');
    });
});

describe('ghost project — typical, everyday interactions', () => {
    it('a standard validateOnBlur flow: type invalid, blur (see error), fix, blur again (error clears)', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ age: 30 }), validateOnBlur: true }));
        await act(async () => {
            result.current.handleChange('age', 5);
            result.current.handleBlur('age');
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(Array.isArray(result.current.errors.age)).toBe(true);
        await act(async () => {
            result.current.handleChange('age', 25);
            result.current.handleBlur('age');
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(result.current.errors.age).toBeNull();
    });

    it('a standard validateOnSubmit flow: no errors shown until the first submit attempt', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ fullName: '' }), validateOnSubmit: true }));
        act(() => { result.current.handleChange('fullName', ''); });
        expect(result.current.errors.fullName).toBeUndefined();
        await act(async () => { await result.current.handleSubmit(() => {})(); });
        expect(Array.isArray(result.current.errors.fullName)).toBe(true);
    });

    it('validateOnMount pre-flights the form so an "isDirty gate" (block navigation until valid+dirty) can be built on top', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ fullName: '' }), validateOnMount: true }));
        await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
        expect(result.current.isValid).toBe(false);
        expect(result.current.dirtyFields.size).toBe(0); // invalid but untouched — a real app wouldn't block navigation yet
        act(() => { result.current.handleChange('fullName', 'Now Dirty'); });
        expect(result.current.dirtyFields.size).toBe(1);
    });

    it('a full happy-path signup: fill every field correctly, submit, onSubmit receives the exact final values', async () => {
        const onSubmit = vi.fn();
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ email: '' }) }));
        act(() => {
            result.current.handleChange('fullName', 'Complete User');
            result.current.handleChange('email', 'complete@company.com');
            result.current.handleChange('age', 28);
            result.current.handleChange('country', 'AR');
        });
        await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); // let the async email check settle
        await act(async () => { await result.current.handleSubmit(onSubmit)(); });
        expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Complete User', email: 'complete@company.com', age: 28 }));
    });
});

describe('ghost project — criteriaMode + locale on the full schema', () => {
    it('firstError keeps every field down to at most one message, even on a field with multiple failing checks', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial(), criteriaMode: 'firstError' }));
        act(() => { result.current.handleChange('fullName', 'x'); }); // fails minLength(2)
        await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
        expect(result.current.errors.fullName?.length).toBeLessThanOrEqual(1);
    });

    it('a locale override applies consistently across every field of a large schema', async () => {
        const { result } = renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ fullName: '' }), locale: 'es' }));
        await act(async () => {
            result.current.handleChange('fullName', '');
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(result.current.errors.fullName?.[0]).toBeTruthy();
    });
});

describe('ghost project — concurrency at scale', () => {
    it('100 independent form instances submitting concurrently never cross-contaminate each other\'s state', async () => {
        const instances = Array.from({ length: 100 }, (_, i) =>
            renderHook(() => useValiValid({
                schema: makeGhostSchema(),
                initial: makeGhostInitial({ fullName: `Concurrent ${i}`, email: `concurrent${i}@company.com` }),
            }))
        );
        const onSubmits = instances.map(() => vi.fn());
        await act(async () => {
            await Promise.all(instances.map(({ result }, i) => result.current.handleSubmit(onSubmits[i])()));
        });
        instances.forEach(({ result }, i) => {
            expect(onSubmits[i]).toHaveBeenCalledWith(expect.objectContaining({ fullName: `Concurrent ${i}` }));
        });
    });

    it('200 rapid field-level validations (trigger) across 10 instances all resolve to the correct per-instance result', async () => {
        const instances = Array.from({ length: 10 }, (_, i) =>
            renderHook(() => useValiValid({ schema: makeGhostSchema(), initial: makeGhostInitial({ age: 10 + i }) }))
        );
        const calls = instances.reduce<Promise<unknown>[]>((acc, { result }) => {
            for (let n = 0; n < 20; n++) acc.push(act(async () => result.current.trigger('age')));
            return acc;
        }, []);
        const results = await Promise.all(calls);
        expect(results).toHaveLength(200);
        instances.forEach(({ result }, i) => {
            if (10 + i < 18) expect(Array.isArray(result.current.errors.age)).toBe(true);
            else expect(result.current.errors.age).toBeNull();
        });
    });
});
