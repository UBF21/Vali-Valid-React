# Warnings — non-blocking severity

## Errors vs. warnings

A `.refine()`/`.superRefine()` check normally fails validation and blocks submission. Tagging it with `{ severity: 'warning' }` (or `{ severity: 'info' }`) changes that: the check never appears in `errors` and never blocks `handleSubmit()` — instead, its message lands in the hook's separate `warnings` state.

```ts
import { vv } from 'vali-valid';

const schema = vv.object({
  password: vv.string().required().minLength(8).refine(
    (v) => v.length >= 12,
    'Consider using 12+ characters for a stronger password.',
    { severity: 'warning' }
  ),
});
```

```tsx
const { form, errors, warnings, handleChange } = useValiValid({
  schema,
  initial: { password: '' },
});

handleChange('password', 'eightchar'); // 10 chars: passes the required minLength(8) check
// errors.password === null           — no blocking error
// warnings.password === ['Consider using 12+ characters for a stronger password.']
```

A field can have both at once — an `errors.password` entry from one check and a `warnings.password` entry from another, independent of each other, computed from the same parse.

## Rendering warnings with distinct styling

Treat `warnings` as a second, lower-severity error list — usually styled as a caption or a yellow/amber hint rather than red:

```tsx
<input value={form.password} onChange={(e) => handleChange('password', e.target.value)} />
{errors.password?.map((msg) => (
  <p key={msg} style={{ color: 'crimson' }}>{msg}</p>
))}
{warnings.password?.map((msg) => (
  <p key={msg} style={{ color: 'goldenrod' }}>{msg}</p>
))}
```

## Submitting with warnings only

`isValid` and `handleSubmit()`'s validity check are both based on `errors` only — `warnings` never factors in. A form with warnings but no errors submits normally:

```tsx
const onSubmit = handleSubmit((values) => {
  // called even if warnings.password has entries, as long as errors.password is null
  api.register(values);
});
```

If you want to surface a warning at submit time without blocking (e.g. a confirmation step, "are you sure you want a weak password?"), read `warnings` inside your own `onSubmit` callback — the hook does not pause submission for you.

## When `warnings` updates

Same lifecycle as `errors`: populated by `handleChange`/`handleBlur` (whichever one is configured to validate), and by `validate()`/`handleSubmit()` for the whole form. `reset()` clears both.
