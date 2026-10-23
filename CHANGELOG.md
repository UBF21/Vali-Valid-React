# Changelog

All notable changes to vali-valid-react are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)

## [2.2.0] — 2026-10-23

### Added
- `useValiValid` — accepts a `ruleSets?: string[]` option, forwarded via `ParseOptions.ruleSets` to
  every `FormController` call. Restricts validation to checks tagged with one of the given
  `ruleSet` values (via `.refine()`'s/`.superRefine()`'s `{ ruleSet: '...' }` option) — e.g. a
  multi-step wizard that only wants the current step's checks to fire. Untagged checks always run.
- `useValiValid` — exposes a new `warnings: Partial<Record<keyof T, string[]>>` state object,
  mirroring `errors` but for non-blocking (`'warning'`/`'info'`-severity) issues. Populated by
  `FormController.validateFieldWithWarnings()`/`.validateFieldWithWarningsAsync()` (one parse per
  field, split into both) on every `handleChange`/`handleBlur` that validates, and by `validate()`/
  `handleSubmit()` for the whole form via `FormController.flattenWarnings()`. `reset()` clears it.

### Notes
- `peerDependencies.vali-valid` requires `>=4.7.2` (bumped from `>=4.4.0`) —
  `validateFieldWithWarnings()`/`.validateFieldWithWarningsAsync()`/`.flattenWarnings()` and
  `ParseOptions.ruleSets` were added to `vali-valid` in that release.

## [2.1.0] — 2026-10-22

### Added
- `useValiValid` — exposes `fieldMeta(field)`, a thin passthrough to `FormController.fieldMeta()`
  returning whatever was passed to that field's `.meta({...})` call (or `undefined`), letting a
  form UI auto-render a label/placeholder/widget without reaching into schema internals.
- `useValiValid` — exposes `validateArrayItem(field, value)` / `validateArrayItemAsync(field, value)`,
  thin passthroughs to `FormController`'s new methods — validate a single array element against
  its item schema in isolation (e.g. live feedback on an "add tag" input) without the whole
  array's own `.min()`/`.max()`/`.arrayUnique()` checks firing. Throws if `field` isn't a
  `vv.array()` field.

### Notes
- `peerDependencies.vali-valid` requires `>=4.4.0` (bumped from `>=4.3.0`) — `fieldMeta()` and
  `validateArrayItem()`/`validateArrayItemAsync()` were added to `FormController` in that release.

## [2.0.0] — 2026-10-21

### Breaking
- `useValiValid` — full rewrite on top of `vali-valid` v4's schema-first `FormController`,
  replacing the removed v3 engine (`ValiValid`/`FieldValidationConfig`). Breaking change vs. the
  previous `1.0.2` release (which targeted `vali-valid@^3.1.0`): dynamic per-field rule mutation
  (`addFieldValidation`/`removeFieldValidation`/`setFieldValidations`/`clearFieldValidations`) is
  gone — `ObjectSchema`'s shape is immutable per instance in v4, so rules are fixed at schema
  definition time. Adds `criteriaMode`/`locale` options (forwarded via v4.3.0's `ParseOptions`
  support on `FormController`), epoch-based staleness guarding for debounced async field
  validation (per-field, not global — editing one field no longer invalidates another field's
  in-flight async work), and a "leave existing error on reject/timeout" contract for debounced
  validation and `trigger()`/`triggerField()`.

### Added
- `useQueryParams` — syncs a `vali-valid` object schema with the browser's query string. Reads
  `window.location.search` with implicit coercion (via `vali-valid/queryparams`'s `queryParams()`,
  applied internally — callers pass a plain `vv.object({...})`, never pre-wrap it);
  `setParam`/`setParams` write back via `history.pushState`/`replaceState` by default; `reset()`
  clears only the schema-owned keys, leaving unrelated query params untouched. Framework-agnostic
  by default (native History API, a `popstate` listener for back/forward navigation, no router
  dependency); optional `getSearch`/`navigate` adapter functions integrate with React Router (or
  any other router) instead, with no new dependency and no `popstate` listener in that mode (the
  adapter owns its own re-render timing). Accepts `repeatedKeyStrategy` (`'last' | 'first' | 'all'`),
  forwarded as-is to the core's `queryParams()`, for a scalar field fed the same query key twice.

### Notes
- `peerDependencies.vali-valid` requires `>=4.3.0`.
- Not yet published — this release lives on `release/2.0.0`, merged locally to `main`, pending the
  publish PR.
