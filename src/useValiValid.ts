import { useCallback, useEffect, useRef, useState } from 'react';
import type { ObjectSchema } from 'vali-valid';
import type { FormErrors, Shape, UseValiValidOptions, UseValiValidReturn } from './internal/types';
import { computeIsValid, deepClone } from './internal/helpers';
import { useValidationOrchestrator } from './internal/useValidationOrchestrator';
import { useFieldTracking } from './internal/useFieldTracking';
import { useSubmissionLifecycle } from './internal/useSubmissionLifecycle';

export type { FormErrors, UseValiValidOptions, UseValiValidReturn } from './internal/types';

/**
 * React hook for form validation with vali-valid v4 — built on `vali-valid/form`'s
 * `FormController`, not the v3 engine.
 *
 * Breaking changes vs. the v3-based hook (1.x): the schema is now a `vv.object({...})` built with
 * vali-valid v4's schema-first API (not an array of `FieldValidationConfig`); there is no
 * automatic per-field value sanitization (`form`/`dirtyFields` always hold raw values — use
 * `.transform()`/`coerce.*` in the schema if you need coercion, applied only at validation time);
 * and dynamic rule mutation (`addFieldValidation`/`removeFieldValidation`/`setFieldValidations`/
 * `clearFieldValidations`) is gone — a field's validation rules are fixed for the schema's
 * lifetime; use `.when()` for conditional validation instead.
 *
 * @template S - The form schema's shape
 * @param options - Hook configuration (see UseValiValidOptions)
 * @returns Form state, errors, and handlers (see UseValiValidReturn)
 *
 * @example
 * const { form, errors, handleChange, handleSubmit, isValid } = useValiValid({
 *   schema: vv.object({
 *     email: vv.string().required().email(),
 *     password: vv.string().required().minLength(8),
 *   }),
 *   initial: { email: '', password: '' },
 * });
 */
export function useValiValid<S extends Shape>(
    options: UseValiValidOptions<S>
): UseValiValidReturn<ObjectSchema<S>['_output']> {
    type T = ObjectSchema<S>['_output'];
    const { schema, initial, validateOnBlur = false, validateOnSubmit = false, debounceMs = 0, criteriaMode = 'all', locale, ruleSets, validateOnMount = false, asyncTimeout = 10_000 } = options;

    const originalInitialRef = useRef<T | null>(null);
    if (originalInitialRef.current === null) originalInitialRef.current = deepClone(initial as T);

    const tracking = useFieldTracking<T>(() => deepClone(originalInitialRef.current!));
    const submission = useSubmissionLifecycle();

    const [form, setForm] = useState<T>(initial as T);
    const [errors, setErrors] = useState<FormErrors<T>>({});
    const [warnings, setWarnings] = useState<Partial<Record<keyof T, string[]>>>({});
    const formRef = useRef<T>(form);
    formRef.current = form;
    const errorsRef = useRef<FormErrors<T>>({});
    errorsRef.current = errors;
    const mountedRef = useRef(false);

    // criteriaMode/locale/ruleSets are construction-time only — a later render passing different
    // values is not picked up, same precedent as the schema itself (see useValidationOrchestrator's doc).
    const parseOptionsRef = useRef({ criteriaMode, locale, ruleSets });

    const onFieldError = useCallback((field: string, error: string[] | null, warning: string[]) => {
        setErrors((prev: FormErrors<T>) => ({ ...prev, [field]: error }));
        setWarnings((prev) => ({ ...prev, [field]: warning }));
    }, []);

    const orchestrator = useValidationOrchestrator<S, T>({
        schema, formRef, parseOptions: parseOptionsRef.current, debounceMs, asyncTimeout, onFieldError,
    });

    const isValid = computeIsValid(errors);

    const validate = useCallback(async (): Promise<FormErrors<T>> => {
        const { errors: allErrors, warnings: allWarnings, epoch } = await orchestrator.validateAll();
        // Skip applying a result a LATER validate()/reset() call has already superseded — same
        // staleness guard per-field async validation already has, applied at the whole-form
        // level too.
        if (orchestrator.epochRef.current === epoch) {
            setErrors(allErrors);
            setWarnings(allWarnings);
        }
        return allErrors;
    }, [orchestrator]);

    useEffect(() => {
        if (!validateOnMount || mountedRef.current) return;
        mountedRef.current = true;
        validate();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const handleChange = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
        // No global epoch bump here — scheduleFieldAsync (inside the orchestrator) bumps THIS
        // field's own epoch on every call, which already supersedes a prior in-flight call for
        // the SAME field without also invalidating unrelated in-flight work on other fields (a
        // global bump on every keystroke would do exactly that to any other async-tainted field).
        //
        // Assign formRef.current directly, BEFORE calling setForm — a setState functional
        // updater is not guaranteed to run synchronously (React 18 batching), so mutating
        // formRef.current only inside the updater risks handleBlur/trigger/watchers reading a
        // stale value if they run before React actually invokes it.
        const next = { ...formRef.current, [field]: value };
        formRef.current = next;
        setForm(next);
        tracking.markDirty(field, value);
        const skipValidation = validateOnBlur || (validateOnSubmit && !submission.isSubmitted);
        if (!skipValidation) orchestrator.runFieldValidation(String(field), value);
    }, [validateOnBlur, validateOnSubmit, submission.isSubmitted, orchestrator, tracking]);

    const handleBlur = useCallback((field: keyof T) => {
        tracking.markTouched(field);
        const shouldValidate = validateOnBlur || (validateOnSubmit && submission.isSubmitted);
        if (shouldValidate) orchestrator.runFieldValidation(String(field), formRef.current[field]);
    }, [validateOnBlur, validateOnSubmit, submission.isSubmitted, orchestrator]);

    const reset = useCallback((newInitial?: Partial<T>) => {
        submission.resetSubmission();
        const next = (newInitial
            ? { ...deepClone(originalInitialRef.current!), ...newInitial }
            : deepClone(originalInitialRef.current!)) as T;
        tracking.resetTracking(next);
        orchestrator.bumpEpoch();
        orchestrator.cancelAllAsync();
        // Same ordering invariant as handleChange/setValues: formRef.current is assigned BEFORE
        // setForm, never inside (or after) a setState call.
        formRef.current = next;
        setForm(next);
        setErrors({});
        setWarnings({});
        orchestrator.setIsValidating(false);
    }, [submission, tracking, orchestrator]);

    const handleSubmit = useCallback(
        // A thrown (non-validation) error from validate() or from the caller's own onSubmit is
        // deliberately NOT caught here — it propagates to the caller of the returned function,
        // same convention as the core engine's "a thrown callback is a programmer error, not a
        // validation failure, and is never silently swallowed" rule. Only beginSubmit/endSubmit's
        // double-submit guard is this function's own responsibility.
        (onSubmit: (form: T) => void | Promise<void>) => async (e?: Event): Promise<void> => {
            e?.preventDefault?.();
            if (!submission.beginSubmit()) return;
            try {
                // Captured BEFORE validate()'s await, not read again afterward — if the user
                // edits the form while validate() is still in flight, onSubmit must receive
                // exactly what was validated, not whatever formRef.current happens to hold by
                // the time the await resolves.
                const snapshot = formRef.current;
                const allErrors = await validate();
                if (computeIsValid(allErrors)) await onSubmit(snapshot);
            } finally {
                submission.endSubmit();
            }
        },
        [validate, submission]
    );

    const setServerErrors = useCallback((serverErrors: Partial<FormErrors<T>>) => {
        setErrors((prev: FormErrors<T>) => ({ ...prev, ...serverErrors }));
    }, []);

    const setValues = useCallback((values: Partial<T>) => {
        const next = { ...formRef.current, ...values };
        formRef.current = next;
        setForm(next);
        Object.keys(values).forEach((k) => tracking.markDirty(k as keyof T, values[k as keyof T]));
        const skipValidation = validateOnBlur || (validateOnSubmit && !submission.isSubmitted);
        if (!skipValidation) {
            Object.keys(values).forEach((k) => orchestrator.runFieldValidation(k, values[k as keyof T]));
        }
    }, [validateOnBlur, validateOnSubmit, submission.isSubmitted, orchestrator, tracking]);

    const trigger = useCallback(async (field?: keyof T): Promise<FormErrors<T>> => {
        if (field === undefined) return validate();
        const fieldKey = String(field);
        const error = await orchestrator.triggerField(fieldKey, formRef.current[field]);
        // `undefined` means "the validator rejected/timed out — leave the existing error as-is"
        // (same contract as the debounced path's "network hiccup" behavior), NOT "clear it".
        if (error === undefined) return errorsRef.current;
        setErrors((prev: FormErrors<T>) => ({ ...prev, [field]: error }));
        return { ...errorsRef.current, [field]: error } as FormErrors<T>;
    }, [validate, orchestrator]);

    const clearErrors = useCallback((field?: keyof T) => {
        if (field !== undefined) setErrors((prev: FormErrors<T>) => ({ ...prev, [field]: null }));
        else setErrors({});
    }, []);

    const getValues = useCallback((): T => deepClone(formRef.current), []);

    const fieldMeta = useCallback((field: keyof T) => orchestrator.fieldMeta(field as keyof S), [orchestrator]);

    const validateArrayItem = useCallback(
        (field: keyof T, value: unknown) => orchestrator.validateArrayItem(field as keyof S, value),
        [orchestrator]
    );

    const validateArrayItemAsync = useCallback(
        (field: keyof T, value: unknown) => orchestrator.validateArrayItemAsync(field as keyof S, value),
        [orchestrator]
    );

    return {
        form,
        errors,
        warnings,
        isValid,
        isValidating: orchestrator.isValidating,
        isSubmitted: submission.isSubmitted,
        isSubmitting: submission.isSubmitting,
        submitCount: submission.submitCount,
        touchedFields: tracking.touchedFields,
        dirtyFields: tracking.dirtyFields,
        handleChange,
        handleBlur,
        validate,
        reset,
        handleSubmit,
        setServerErrors,
        setValues,
        trigger,
        clearErrors,
        getValues,
        fieldMeta,
        validateArrayItem,
        validateArrayItemAsync,
    };
}
