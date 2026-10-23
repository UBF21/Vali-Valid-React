import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormController } from 'vali-valid/form';
import type { ParseOptions } from 'vali-valid';
import { decrementInFlight, incrementInFlight, isStaleEpoch, withTimeout } from './helpers';
import type { Shape } from './types';

interface UseAsyncFieldValidationDeps<S extends Shape> {
    fc: FormController<S>;
    parseOptions: ParseOptions;
    debounceMs: number;
    asyncTimeout: number;
}

/** One field's pending async-validation call: the field name, the NEW value being validated
 * (frozen at schedule time — this field's own edit), and a THUNK for the full-form snapshot
 * `.when()`-dependent fields need. `getAllData` is called at SETTLE time, not schedule time —
 * if it were frozen too, a sibling field edited during this field's debounce/in-flight window
 * would validate against stale sibling data (silently wrong result for a cross-field check). */
interface FieldCall {
    field: string;
    value: unknown;
    getAllData: () => Record<string, unknown>;
}

type OnResolve = (result: { errors: string[] | null; warnings: string[] }) => void;

/**
 * Encapsulates the debounced-async-field-validation machinery shared by `handleChange`/
 * `handleBlur`/`setValues` in `useValiValid`: scheduling a debounced `validateFieldAsync()` call,
 * guarding its result against a newer call on the same field superseding it (stale-result race —
 * same concern `vali-valid/form`'s `createStaleGuard()` solves, reimplemented here with its own
 * per-field + global epoch pair since this hook also needs the SAME epoch for whole-form
 * `validate()` to invalidate in-flight field-level results on a fresh submit/reset), and reporting
 * whether anything is still in flight (`isValidating`).
 */
export function useAsyncFieldValidation<S extends Shape>({ fc, parseOptions, debounceMs, asyncTimeout }: UseAsyncFieldValidationDeps<S>) {
    const [isValidating, setIsValidating] = useState(false);
    // Global epoch: bumped by the caller (handleChange/reset/validate) to invalidate stale results
    const epochRef = useRef(0);
    // Per-field epoch: bumped by cancelFieldAsync to cancel one field without breaking validate()
    const fieldEpochRef = useRef<Map<string, number>>(new Map());
    const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
    const asyncInFlightRef = useRef<Map<string, number>>(new Map());

    const checkIsValidating = useCallback(() => {
        if (debounceTimersRef.current.size === 0 && asyncInFlightRef.current.size === 0) setIsValidating(false);
    }, []);

    const cancelFieldAsync = useCallback((field: string) => {
        const existing = debounceTimersRef.current.get(field);
        if (existing) { clearTimeout(existing); debounceTimersRef.current.delete(field); }
        asyncInFlightRef.current.delete(field);
        fieldEpochRef.current.set(field, (fieldEpochRef.current.get(field) ?? 0) + 1);
        checkIsValidating();
    }, [checkIsValidating]);

    const cancelAll = useCallback(() => {
        debounceTimersRef.current.forEach((t) => clearTimeout(t));
        debounceTimersRef.current.clear();
        asyncInFlightRef.current.clear();
    }, []);

    const bumpEpoch = useCallback(() => {
        epochRef.current += 1;
        return epochRef.current;
    }, []);

    useEffect(() => {
        return () => {
            cancelAll();
            epochRef.current = -1; // sentinel: stale check always fails after unmount
        };
    }, [cancelAll]);

    const settleField = useCallback(async (call: FieldCall, snapshot: { epoch: number; fieldEpoch: number }, onResolve: OnResolve) => {
        const result = await withTimeout(fc.validateFieldWithWarningsAsync(call.field as keyof S, call.value, call.getAllData(), parseOptions), asyncTimeout);
        if (!isStaleEpoch(epochRef, fieldEpochRef.current, { field: call.field, ...snapshot })) onResolve(result);
    }, [fc, parseOptions, asyncTimeout]);

    const runFieldSettle = useCallback(async (call: FieldCall, snapshot: { epoch: number; fieldEpoch: number }, onResolve: OnResolve) => {
        debounceTimersRef.current.delete(call.field);
        incrementInFlight(asyncInFlightRef.current, call.field);
        try {
            await settleField(call, snapshot, onResolve);
        } catch {
            // leave existing error — matches the v3 hook's documented "network hiccup keeps the
            // last known-good error state" behavior for a rejected/timed-out async validator.
        } finally {
            decrementInFlight(asyncInFlightRef.current, call.field);
            checkIsValidating();
        }
    }, [settleField, checkIsValidating]);

    /** `delayMs` defaults to the hook's configured `debounceMs` — pass `0` explicitly for a field
     * with no async rule of its own that still needs the SAME epoch-guarded, unmount-safe
     * scheduling as a genuinely debounced field (because the overall schema is async-tainted —
     * see `useValidationOrchestrator`'s doc), without actually imposing the user's debounce delay
     * on a field that was never meant to be debounced.
     *
     * Bumps THIS FIELD's own epoch on every call — not the global one — so a new call for field
     * A automatically supersedes a still-in-flight older call for field A, without also
     * invalidating any OTHER field's unrelated in-flight work (which a global epoch bump would
     * do, since every scheduled call captures whatever the global epoch happens to be at that
     * moment). The global epoch (`bumpEpoch()`) is reserved for true whole-form invalidation
     * (`validate()`/`reset()`), not per-keystroke field changes. */
    const scheduleFieldAsync = useCallback((call: FieldCall, onResolve: OnResolve, delayMs: number = debounceMs) => {
        const existing = debounceTimersRef.current.get(call.field);
        if (existing) clearTimeout(existing);
        setIsValidating(true);
        const fieldEpoch = (fieldEpochRef.current.get(call.field) ?? 0) + 1;
        fieldEpochRef.current.set(call.field, fieldEpoch);
        const snapshot = { epoch: epochRef.current, fieldEpoch };
        const timer = setTimeout(() => runFieldSettle(call, snapshot, onResolve), delayMs);
        debounceTimersRef.current.set(call.field, timer);
    }, [debounceMs, runFieldSettle]);

    return { isValidating, setIsValidating, scheduleFieldAsync, cancelFieldAsync, cancelAll, bumpEpoch, epochRef };
}
