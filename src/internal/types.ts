import type { ObjectSchema, ParseOptions, Schema } from 'vali-valid';

/** Local structural mirror of vali-valid's internal `Shape` type (not re-exported from the main
 * entry or `vali-valid/form`) — TS structural typing means this satisfies `FormController<S>`'s
 * real constraint without needing the actual type exported. */
export type Shape = Record<string, Schema<unknown, any>>;

/** Per-field error state: `undefined` = untouched/never validated, `null` = valid, `string[]` =
 * one or more error messages. Re-defined here — `vali-valid` v4 dropped the v3 engine this type
 * used to live on; it's purely a form-UI concept now, owned by this adapter. */
export type FormErrors<T> = { [K in keyof T]?: string[] | null };

/**
 * Options for the `useValiValid` React hook.
 * @template S - The form's `vali-valid` object schema shape.
 */
export interface UseValiValidOptions<S extends Shape> {
    /** The form's schema — built with `vv.object({...})`, same as any other vali-valid v4 schema. */
    schema: ObjectSchema<S>;
    /** Initial form values (raw — stored and compared as-is, no automatic sanitization/coercion). */
    initial: ObjectSchema<S>['_output'];
    /** Validate each field when it loses focus. Default: false */
    validateOnBlur?: boolean;
    /** Only validate after the first submit attempt. Default: false */
    validateOnSubmit?: boolean;
    /** Debounce delay (ms) before running async validators on change. Default: 0 */
    debounceMs?: number;
    /** 'all' returns all errors per field; 'firstError' stops at the first. Default: 'all' */
    criteriaMode?: ParseOptions['criteriaMode'];
    /** Per-instance locale override (e.g. 'en', 'es', 'pt', 'fr', 'de'). Does not mutate the global locale. */
    locale?: string;
    /** Restricts validation to checks tagged with one of these `ruleSet` values (via `.refine()`'s/
     * `.superRefine()`'s `{ ruleSet: '...' }` option) — e.g. a multi-step wizard that only wants
     * step 1's checks to run while on step 1. Forwarded as-is to every `FormController` call via
     * `ParseOptions.ruleSets`. Untagged checks always run regardless of this setting. */
    ruleSets?: string[];
    /** Run full validation when the component mounts. Default: false */
    validateOnMount?: boolean;
    /** Timeout (ms) for async validators. Validators that exceed this are rejected. Default: 10000 */
    asyncTimeout?: number;
}

/**
 * Return value of `useValiValid`.
 * @template T - Form data shape (inferred from the schema's output type)
 */
export interface UseValiValidReturn<T extends Record<string, any>> {
    /** Current form values. */
    form: T;
    /** Per-field error state. undefined=untouched, null=valid, string[]=errors */
    errors: FormErrors<T>;
    /** Per-field non-blocking (`'warning'`/`'info'`-severity) messages, from the same parse that
     * produced `errors` — a field can appear here and in `errors` at once (independent severities
     * on the same field), or only here. Absent/`[]` means no warnings for that field. Updated by
     * `handleChange`/`handleBlur`'s per-field validation and by whole-form `validate()`/
     * `handleSubmit()`. */
    warnings: Partial<Record<keyof T, string[]>>;
    /** True when all validated fields are null (valid) or untouched. */
    isValid: boolean;
    /** True while async validation is in progress. */
    isValidating: boolean;
    /** True after the first handleSubmit() call. */
    isSubmitted: boolean;
    /** True while handleSubmit() is executing (prevents double-submit). */
    isSubmitting: boolean;
    /** Number of times handleSubmit() has been called. */
    submitCount: number;
    /** Set of fields the user has blurred at least once. */
    touchedFields: Set<keyof T>;
    /** Set of fields whose value differs from the initial value. */
    dirtyFields: Set<keyof T>;
    /** Update a field value and optionally trigger validation. `value` is constrained to the
     * field's own type — `handleChange('age', 'not-a-number')` is a compile error. */
    handleChange: <K extends keyof T>(field: K, value: T[K]) => void;
    /** Mark a field as touched and optionally trigger blur validation. */
    handleBlur: (field: keyof T) => void;
    /** Runs full validation (sync + async) on all fields. Returns FormErrors<T>. */
    validate: () => Promise<FormErrors<T>>;
    /** Resets form to initial values and clears all errors and state. */
    reset: (initial?: Partial<T>) => void;
    /** Wraps a submit handler: validates first, calls handler only if valid. */
    handleSubmit: (onSubmit: (form: T) => void | Promise<void>) => (e?: Event) => Promise<void>;
    /** Injects server-side errors into the error state. */
    setServerErrors: (errors: Partial<FormErrors<T>>) => void;
    /** Programmatically set one or more field values. */
    setValues: (values: Partial<T>) => void;
    /** Manually trigger validation for a field or all fields. Returns FormErrors<T>. */
    trigger: (field?: keyof T) => Promise<FormErrors<T>>;
    /** Clears errors for one field (or all fields if no argument). */
    clearErrors: (field?: keyof T) => void;
    /** Returns a deep clone of the current form state. */
    getValues: () => T;
    /** Returns whatever was passed to `field`'s `.meta({...})` call on the schema, or `undefined`
     * if the field never called `.meta()`. Lets the UI auto-render a label/placeholder/widget
     * without reaching into schema internals. */
    fieldMeta: (field: keyof T) => Record<string, unknown> | undefined;
    /** Validates a single array element against `field`'s item schema in isolation — e.g. live
     * feedback on an "add tag" input before it's pushed into the array — without re-running the
     * whole array's own `.min()`/`.max()`/`.arrayUnique()` checks. Throws if `field` isn't a
     * `vv.array()` field. Returns `null` if the item is valid, otherwise its error messages. */
    validateArrayItem: (field: keyof T, value: unknown) => string[] | null;
    /** Async counterpart of `validateArrayItem()` for an item schema with async rules. */
    validateArrayItemAsync: (field: keyof T, value: unknown) => Promise<string[] | null>;
}
