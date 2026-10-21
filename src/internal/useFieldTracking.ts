import { useCallback, useRef, useState } from 'react';

/**
 * Tracks which fields the user has blurred at least once (`touchedFields`) and which fields'
 * current value differs from a comparison baseline (`dirtyFields`) — bookkeeping that needs no
 * knowledge of validation, errors, or async work, so it's split out from the main hook entirely.
 */
export function useFieldTracking<T extends Record<string, any>>(getInitialBase: () => T) {
    const [touchedFields, setTouchedFields] = useState<Set<keyof T>>(new Set());
    const [dirtyFields, setDirtyFields] = useState<Set<keyof T>>(new Set());
    // Lazy ref init — getInitialBase() (a deepClone) only runs once, on the first render, not on
    // every re-render the way passing an eagerly-computed value into useRef(...) would.
    const dirtyBaseRef = useRef<T | null>(null);
    if (dirtyBaseRef.current === null) dirtyBaseRef.current = getInitialBase();

    const markTouched = useCallback((field: keyof T) => {
        setTouchedFields((prev) => {
            const next = new Set(prev);
            next.add(field);
            return next;
        });
    }, []);

    /** Reference equality, not deep equality — assigning a new-but-deep-equal object/array/Date
     * to a field marks it dirty even if its content matches the baseline. Known, accepted
     * limitation (same as v3): a deep-equal check would need its own semantics for what "equal"
     * means per schema type, which is out of scope here. */
    const markDirty = useCallback((field: keyof T, value: unknown) => {
        setDirtyFields((prev) => {
            const next = new Set(prev);
            if (value !== dirtyBaseRef.current![field]) next.add(field);
            else next.delete(field);
            return next;
        });
    }, []);

    const resetTracking = useCallback((newBase: T) => {
        dirtyBaseRef.current = newBase;
        setTouchedFields(new Set());
        setDirtyFields(new Set());
    }, []);

    return { touchedFields, dirtyFields, markTouched, markDirty, resetTracking, dirtyBaseRef };
}
