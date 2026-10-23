# Async validation

## Writing an async rule

Any `.refine()`/`.superRefine()` call with an `async` predicate makes a field (and the whole schema) async:

```ts
import { vv } from 'vali-valid';

const registerSchema = vv.object({
  username: vv.string().required().minLength(3).maxLength(20).refine(
    async (value) => {
      const res = await fetch(`/api/users/check?username=${value}`);
      const { available } = await res.json();
      return available; // true = valid, false = invalid
    },
    'Username is already taken.'
  ),
  email: vv.string().required().email(),
});
```

## Debouncing it

```tsx
const { form, errors, isValidating, handleChange } = useValiValid({
  schema: registerSchema,
  initial: { username: '', email: '' },
  debounceMs: 400, // wait 400ms after the last keystroke before calling the async rule
});
```

```tsx
<input value={form.username} onChange={(e) => handleChange('username', e.target.value)} />
{isValidating && <span>Checking…</span>}
{errors.username?.map((msg) => <p key={msg}>{msg}</p>)}
```

`debounceMs` only delays fields that actually have an async rule of their own. A sync field in the same schema is still validated immediately — the schema-wide "this schema has async somewhere" flag changes *how* every field is validated internally (every field routes through the same async-safe machinery once any field has an async rule), but it does not add an artificial delay to a field that was never meant to be debounced.

## Why typing fast into an async field is safe

Every keystroke in a debounced async field schedules a fresh validation call and bumps that field's own internal epoch — a counter that identifies "the Nth call for this specific field." When an in-flight call for an older value finally resolves, the hook checks whether its epoch is still the most recent one for that field:

- **Still current** → the result is applied to `errors`/`warnings`.
- **Superseded** (the user typed again, or `validate()`/`reset()` ran in the meantime) → the result is silently dropped.

Concretely: type `a`, `ab`, `abc` quickly into a username field with `debounceMs: 400`. Only the debounce timer for `abc` ever fires a request (the first two timers are cleared on each new keystroke). If you instead have a slow network and the `ab` request is somehow still in flight when the `abc` response comes back, the `ab` response is the one that gets dropped — the guard tracks "are you still the latest call for this field," not "did you resolve first."

This same guard exists at two levels:

- **Per-field** — a new call for field X supersedes only the previous in-flight call for field X. Editing a different field never cancels or invalidates this field's pending check.
- **Whole-form** — calling `validate()`, `handleSubmit()`, or `reset()` bumps a global epoch. Any field-level async call still in flight when that happens is dropped even if it would have resolved to a "current" value, because the whole-form operation is considered the newer source of truth.

## Network failures

If an async validator rejects or times out (see `asyncTimeout`, default `10000`ms), the hook does **not** clear or overwrite the field's existing error — it leaves the last known-good result in place, the same way a network hiccup is handled everywhere else in the hook (`trigger()` included). `isValidating` still flips back to `false` once the call settles, so the UI doesn't get stuck showing "Checking…" forever.

## `.when()`-dependent watcher fields

If a field's validity depends on another field via `.when()`, changing the field being watched re-validates the dependent field too, using the *current* form snapshot at the moment the dependent check actually runs — not the snapshot from when it was scheduled. If a sibling field changes again during the watched field's debounce window, the dependent check sees the freshest data when it finally settles, not a stale snapshot frozen earlier.
