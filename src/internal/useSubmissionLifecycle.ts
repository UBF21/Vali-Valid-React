import { useCallback, useRef, useState } from 'react';

/**
 * Tracks submit-attempt state (`isSubmitted`/`submitCount`) and in-flight-submit guarding
 * (`isSubmitting`, preventing a double-submit from a fast double-click) — independent of what
 * `handleSubmit` actually validates or calls, so it's split out from the main hook.
 */
export function useSubmissionLifecycle() {
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [submitCount, setSubmitCount] = useState(0);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const isSubmittingRef = useRef(false);

    const beginSubmit = useCallback((): boolean => {
        if (isSubmittingRef.current) return false;
        isSubmittingRef.current = true;
        setIsSubmitting(true);
        setIsSubmitted(true);
        setSubmitCount((n) => n + 1);
        return true;
    }, []);

    const endSubmit = useCallback(() => {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
    }, []);

    const resetSubmission = useCallback(() => {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setIsSubmitted(false);
        setSubmitCount(0);
    }, []);

    return { isSubmitted, submitCount, isSubmitting, beginSubmit, endSubmit, resetSubmission };
}
