import { useCallback, useRef } from 'react';
import { FormController } from 'vali-valid/form';
import type { ObjectSchema, ParseOptions, SafeParseResult } from 'vali-valid';
import type { FormErrors, Shape } from './types';
import { toFullErrors, toFullWarnings, withTimeout } from './helpers';
import { useAsyncFieldValidation } from './useAsyncFieldValidation';

interface UseValidationOrchestratorDeps<S extends Shape, T> {
    schema: ObjectSchema<S>;
    formRef: { current: T };
    parseOptions: ParseOptions;
    debounceMs: number;
    asyncTimeout: number;
    onFieldError: (field: string, error: string[] | null, warnings: string[]) => void;
}

/**
 * Owns everything needed to validate a form against its `FormController` — the controller
 * itself, per-field async-rule detection, sync+debounced-async single-field validation (plus
 * re-validating any `.when()`-dependent watcher fields), and whole-form validation. Reports
 * results back via `onFieldError`/its return values rather than touching React state directly,
 * so it stays independent of how the caller stores `form`/`errors`.
 *
 * `_hasAsync` on an `ObjectSchema` is a SCHEMA-WIDE flag — true the moment ANY field has an async
 * rule, not just the field being validated. `schema.safeParse()` (what `FormController.
 * validateField()` calls) throws "use safeParseAsync() instead" whenever that flag is set,
 * REGARDLESS of which field is being checked. So once a schema has async anywhere, NO field can
 * ever be validated via the plain sync path again — every field's check (and every watcher
 * re-check) goes through `useAsyncFieldValidation`'s `scheduleFieldAsync()`, which gives it the
 * same epoch-guarded, unmount-safe handling a genuinely async field gets. Only fields with their
 * OWN async rule (`hasAsyncRules()`) get the user's configured `debounceMs` delay; everything else
 * schedules with `delayMs: 0` — same safety, no artificial lag for a field that isn't actually slow.
 */
export function useValidationOrchestrator<S extends Shape, T extends Record<string, any>>({
    schema, formRef, parseOptions, debounceMs, asyncTimeout, onFieldError,
}: UseValidationOrchestratorDeps<S, T>) {
    const fcRef = useRef<FormController<S>>(new FormController(schema));
    const fieldNamesRef = useRef<string[]>(Object.keys(schema.shape));
    const fieldSchemasRef = useRef<S>(schema.shape);
    const schemaHasAsyncRef = useRef<boolean>(schema._hasAsync);

    const asyncValidation = useAsyncFieldValidation<S>({ fc: fcRef.current, parseOptions, debounceMs, asyncTimeout });

    const hasAsyncRules = useCallback((field: string): boolean => {
        const fieldSchema = fieldSchemasRef.current[field];
        return fieldSchema ? fieldSchema._hasAsync : false;
    }, []);

    const scheduleAsyncField = useCallback((field: string, value: unknown) => {
        const delayMs = hasAsyncRules(field) ? debounceMs : 0;
        // getAllData reads formRef.current at SETTLE time (inside useAsyncFieldValidation), not
        // here at schedule time — a sibling field edited during this field's debounce/in-flight
        // window must not make a `.when()`-dependent check validate against stale sibling data.
        asyncValidation.scheduleFieldAsync({ field, value, getAllData: () => formRef.current }, (result) => onFieldError(field, result.errors, result.warnings), delayMs);
    }, [formRef, debounceMs, hasAsyncRules, asyncValidation, onFieldError]);

    const revalidateWatchers = useCallback((fieldKey: string) => {
        fcRef.current.watchersOf(fieldKey).forEach((wf: string) => {
            const value = (formRef.current as Record<string, unknown>)[wf];
            if (!schemaHasAsyncRef.current) {
                const result = fcRef.current.validateFieldWithWarnings(wf as keyof S, value, formRef.current, parseOptions);
                onFieldError(wf, result.errors, result.warnings);
            } else {
                scheduleAsyncField(wf, value);
            }
        });
    }, [formRef, parseOptions, onFieldError, scheduleAsyncField]);

    const runFieldValidation = useCallback((field: string, value: unknown) => {
        if (!schemaHasAsyncRef.current) {
            const result = fcRef.current.validateFieldWithWarnings(field as keyof S, value, formRef.current, parseOptions);
            onFieldError(field, result.errors, result.warnings);
        } else {
            scheduleAsyncField(field, value);
        }
        revalidateWatchers(field);
    }, [formRef, parseOptions, onFieldError, scheduleAsyncField, revalidateWatchers]);

    /** Returns the epoch this call bumped to alongside the errors/warnings, so the caller can tell
     * whether a LATER validate()/reset() call superseded this one before applying the result — the
     * same staleness concern per-field async validation guards against, at the whole-form level. */
    const validateAll = useCallback(async (): Promise<{ errors: FormErrors<T>; warnings: Partial<Record<keyof T, string[]>>; epoch: number }> => {
        asyncValidation.cancelAll();
        const epoch = asyncValidation.bumpEpoch();
        asyncValidation.setIsValidating(true);
        try {
            const result: SafeParseResult<unknown> = await fcRef.current.validateAllAsync(formRef.current, parseOptions);
            return {
                errors: toFullErrors<T>(fcRef.current, fieldNamesRef.current, result),
                warnings: toFullWarnings<T>(fcRef.current, fieldNamesRef.current, result),
                epoch,
            };
        } finally {
            if (asyncValidation.epochRef.current === epoch) asyncValidation.setIsValidating(false);
        }
    }, [formRef, parseOptions, asyncValidation]);

    /** Returns `undefined` (meaning: leave the field's existing error state untouched) when the
     * async validator rejects or times out — same "network hiccup keeps the last known-good
     * error" contract `useAsyncFieldValidation`'s debounced path has, applied here too so a
     * manual `trigger()` call doesn't throw an unhandled rejection where every other validation
     * path in this hook deliberately swallows the identical failure. Also cascades to any
     * `.when()`-dependent watcher field, same as the debounced path does. */
    const triggerField = useCallback(async (field: string, value: unknown): Promise<string[] | null | undefined> => {
        asyncValidation.cancelFieldAsync(field);
        revalidateWatchers(field);
        if (!schemaHasAsyncRef.current) return fcRef.current.validateField(field as keyof S, value, formRef.current, parseOptions);
        const validateNow = () => fcRef.current.validateFieldAsync(field as keyof S, value, formRef.current, parseOptions);
        const run = hasAsyncRules(field) ? () => withTimeout(validateNow(), asyncTimeout) : validateNow;
        asyncValidation.setIsValidating(true);
        try {
            return await run();
        } catch {
            return undefined;
        } finally {
            asyncValidation.setIsValidating(false);
        }
    }, [formRef, parseOptions, asyncTimeout, hasAsyncRules, asyncValidation, revalidateWatchers]);

    const fieldMeta = useCallback((field: keyof S) => fcRef.current.fieldMeta(field), []);

    const validateArrayItem = useCallback(
        (field: keyof S, value: unknown) => fcRef.current.validateArrayItem(field, value, parseOptions),
        [parseOptions]
    );

    const validateArrayItemAsync = useCallback(
        (field: keyof S, value: unknown) => fcRef.current.validateArrayItemAsync(field, value, parseOptions),
        [parseOptions]
    );

    return {
        isValidating: asyncValidation.isValidating,
        runFieldValidation,
        validateAll,
        triggerField,
        cancelFieldAsync: asyncValidation.cancelFieldAsync,
        cancelAllAsync: asyncValidation.cancelAll,
        bumpEpoch: asyncValidation.bumpEpoch,
        epochRef: asyncValidation.epochRef,
        setIsValidating: asyncValidation.setIsValidating,
        fieldMeta,
        validateArrayItem,
        validateArrayItemAsync,
    };
}
