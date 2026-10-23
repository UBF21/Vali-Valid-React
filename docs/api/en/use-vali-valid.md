# `useValiValid()` API reference

```ts
function useValiValid<S extends Shape>(
  options: UseValiValidOptions<S>
): UseValiValidReturn<ObjectSchema<S>['_output']>
```

`S` is the schema's field shape (`Record<string, Schema<unknown, any>>`); the hook infers the form's data type `T` from `ObjectSchema<S>['_output']`.

## Options (`UseValiValidOptions<S>`)

| Option | Type | Default | Description |
|---|---|---|---|
| `schema` | `ObjectSchema<S>` | required | The form's schema, built with `vv.object({...})`. Construction-time only — changing the schema reference on a later render has no effect; mount a new hook instance instead. |
| `initial` | `ObjectSchema<S>['_output']` | required | Initial form values. Stored and compared as-is — no automatic sanitization or coercion. Use `.transform()`/`coerce.*` in the schema if you need coercion at validation time. |
| `validateOnBlur` | `boolean` | `false` | Validate a field when it loses focus (`handleBlur`). |
| `validateOnSubmit` | `boolean` | `false` | Suppress per-keystroke/per-blur validation until the first `handleSubmit()` call; after that, validation runs normally on every change. |
| `debounceMs` | `number` | `0` | Debounce delay (ms) before an async validator runs, for fields that have an async rule of their own. Fields without their own async rule in an otherwise-async schema still validate with no artificial delay. |
| `criteriaMode` | `'all' \| 'firstError'` | `'all'` | `'all'` returns every failing rule per field as `string[]`; `'firstError'` stops at the first failing rule. |
| `locale` | `string` | global locale | Per-instance locale override (e.g. `'en'`, `'es'`, `'pt'`, `'fr'`, `'de'`). Does not mutate the global `vali-valid` locale. |
| `ruleSets` | `string[]` | `undefined` (all tagged checks run) | Restricts validation to checks tagged with one of these `ruleSet` values via `.refine()`'s/`.superRefine()`'s `{ ruleSet: '...' }` option. Untagged checks always run. **Construction-time only** — see [rulesets-wizards.md](../../guides/en/rulesets-wizards.md). |
| `validateOnMount` | `boolean` | `false` | Run full validation (`validate()`) once, immediately on mount. |
| `asyncTimeout` | `number` | `10000` | Timeout (ms) for an async validator. A validator that exceeds this is treated as rejected — the field's existing error state is left untouched (see [async-validation.md](../../guides/en/async-validation.md)). |

## Return value (`UseValiValidReturn<T>`)

### State

| Property | Type | Description |
|---|---|---|
| `form` | `T` | Current form values. |
| `errors` | `FormErrors<T>` = `{ [K in keyof T]?: string[] \| null }` | Per-field error state. `undefined` = never validated, `null` = currently valid, `string[]` = one or more error messages. |
| `warnings` | `Partial<Record<keyof T, string[]>>` | Per-field non-blocking (`'warning'`/`'info'`-severity) messages from the same parse that produced `errors`. A field can appear in both independently. `undefined`/`[]` means no warnings for that field. |
| `isValid` | `boolean` | `true` when every validated field's error is `null` or the field has never been validated. |
| `isValidating` | `boolean` | `true` while any async validation (debounced, in-flight, or a whole-form `validate()`) is pending. |
| `isSubmitted` | `boolean` | `true` after the first `handleSubmit()` call, until `reset()`. |
| `isSubmitting` | `boolean` | `true` while a `handleSubmit()` call is actively running (guards against a double-click re-triggering submission). |
| `submitCount` | `number` | Number of times `handleSubmit()` has run. |
| `touchedFields` | `Set<keyof T>` | Fields the user has blurred at least once (`handleBlur` was called for them). |
| `dirtyFields` | `Set<keyof T>` | Fields whose current value differs from the initial value, by reference equality (not deep equality — assigning a new-but-deep-equal object/array/Date still marks the field dirty). |

### Methods

| Method | Signature | Description |
|---|---|---|
| `handleChange` | `<K extends keyof T>(field: K, value: T[K]) => void` | Updates a field's value (type-checked against the field's own type) and marks it dirty. Triggers validation for that field (and any `.when()`-dependent watcher field) unless `validateOnBlur` or `validateOnSubmit` (pre-first-submit) suppresses it. |
| `handleBlur` | `(field: keyof T) => void` | Marks a field as touched. Triggers validation for that field if `validateOnBlur` is true, or if `validateOnSubmit` is true and the form has already been submitted once. |
| `validate` | `() => Promise<FormErrors<T>>` | Runs full validation (sync + async) on every field, updates `errors`/`warnings`, and returns the resulting `FormErrors<T>`. A later `validate()`/`reset()` call started before this one resolves supersedes it — this call's result is discarded if stale. |
| `reset` | `(initial?: Partial<T>) => void` | Resets `form` to the hook's original `initial` (merged with the optional `initial` argument's overrides), clears `errors`/`warnings`/`touchedFields`/`dirtyFields`/submission state, and cancels any in-flight async validation. |
| `handleSubmit` | `(onSubmit: (form: T) => void \| Promise<void>) => (e?: Event) => Promise<void>` | Returns an event handler: calls `e.preventDefault()` if `e` is given, guards against double-submission, runs `validate()`, and calls `onSubmit` with a snapshot of `form` taken *before* validation started — only if the validation result is valid. A thrown error from `onSubmit` or from `validate()` itself propagates to the caller; it is not swallowed. |
| `setServerErrors` | `(errors: Partial<FormErrors<T>>) => void` | Merges the given errors into `errors`, overwriting only the fields provided. Use after a server-side validation failure (e.g. HTTP 422). |
| `setValues` | `(values: Partial<T>) => void` | Programmatically sets one or more field values, marks each dirty, and triggers validation for each (subject to the same `validateOnBlur`/`validateOnSubmit` suppression as `handleChange`). |
| `trigger` | `(field?: keyof T) => Promise<FormErrors<T>>` | Manually validates one field (or every field, if called with no argument — equivalent to `validate()`). Returns the updated `FormErrors<T>`. If the field's async validator rejects or times out, the existing error for that field is left as-is (represented internally as `undefined`, not cleared) rather than being overwritten. |
| `clearErrors` | `(field?: keyof T) => void` | Sets one field's error to `null` (valid), or clears every field's error to `{}` if called with no argument. Does not affect `warnings`. |
| `getValues` | `() => T` | Returns a deep clone of the current form state — safe to mutate without affecting `form`. |
| `fieldMeta` | `(field: keyof T) => Record<string, unknown> \| undefined` | Returns whatever was passed to that field's `.meta({...})` call on the schema, or `undefined` if the field never called `.meta()`. Useful for auto-rendering a label/placeholder/widget from the schema instead of hardcoding it in JSX. |
| `validateArrayItem` | `(field: keyof T, value: unknown) => string[] \| null` | Validates `value` against `field`'s array item schema in isolation — does not run the array's own `.min()`/`.max()`/`.arrayUnique()` checks. Returns `null` if valid, otherwise the item's error messages. **Throws** if `field` is not a `vv.array()` field. |
| `validateArrayItemAsync` | `(field: keyof T, value: unknown) => Promise<string[] \| null>` | Async counterpart of `validateArrayItem` for an item schema with its own async rule(s). Same isolation and throw behavior. |

## Type definitions

```ts
type Shape = Record<string, Schema<unknown, any>>;

type FormErrors<T> = { [K in keyof T]?: string[] | null };

interface UseValiValidOptions<S extends Shape> {
  schema: ObjectSchema<S>;
  initial: ObjectSchema<S>['_output'];
  validateOnBlur?: boolean;
  validateOnSubmit?: boolean;
  debounceMs?: number;
  criteriaMode?: ParseOptions['criteriaMode'];
  locale?: string;
  ruleSets?: string[];
  validateOnMount?: boolean;
  asyncTimeout?: number;
}

interface UseValiValidReturn<T extends Record<string, any>> {
  form: T;
  errors: FormErrors<T>;
  warnings: Partial<Record<keyof T, string[]>>;
  isValid: boolean;
  isValidating: boolean;
  isSubmitted: boolean;
  isSubmitting: boolean;
  submitCount: number;
  touchedFields: Set<keyof T>;
  dirtyFields: Set<keyof T>;
  handleChange: <K extends keyof T>(field: K, value: T[K]) => void;
  handleBlur: (field: keyof T) => void;
  validate: () => Promise<FormErrors<T>>;
  reset: (initial?: Partial<T>) => void;
  handleSubmit: (onSubmit: (form: T) => void | Promise<void>) => (e?: Event) => Promise<void>;
  setServerErrors: (errors: Partial<FormErrors<T>>) => void;
  setValues: (values: Partial<T>) => void;
  trigger: (field?: keyof T) => Promise<FormErrors<T>>;
  clearErrors: (field?: keyof T) => void;
  getValues: () => T;
  fieldMeta: (field: keyof T) => Record<string, unknown> | undefined;
  validateArrayItem: (field: keyof T, value: unknown) => string[] | null;
  validateArrayItemAsync: (field: keyof T, value: unknown) => Promise<string[] | null>;
}
```

## Breaking changes vs. the v3-based hook (1.x)

- The schema is a `vv.object({...})` built with `vali-valid` v4's schema-first API, not an array of `FieldValidationConfig`.
- There is no automatic per-field value sanitization — `form`/`dirtyFields` always hold raw values. Use `.transform()`/`coerce.*` in the schema for coercion, applied only at validation time.
- Dynamic rule mutation (`addFieldValidation`/`removeFieldValidation`/`setFieldValidations`/`clearFieldValidations`) is gone — a field's validation rules are fixed for the schema's lifetime. Use `.when()` for conditional validation instead.
