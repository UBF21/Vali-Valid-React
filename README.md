# vali-valid-react

React hook for [vali-valid](https://www.npmjs.com/package/vali-valid) v4 — schema-first form validation, built on `vali-valid/form`'s framework-agnostic `FormController`.

[![npm](https://img.shields.io/npm/v/vali-valid-react)](https://www.npmjs.com/package/vali-valid-react)
[![license](https://img.shields.io/npm/l/vali-valid-react)](LICENSE)

🇬🇧 English | [🇪🇸 Español](./README.es.md)

---

## Why this adapter

`useValiValid` is a validation-engine adapter, not a full form library — it does not manage field registration, array fields as a first-class concept, or a `Controller`-style render-prop API the way react-hook-form does. What it gives you instead:

- **One schema, no glue code.** Write the validation rules once with `vv.object({...})` and get `form`/`errors`/`handleChange`/`handleSubmit` wired up — no hand-rolled `useState` + `useEffect` + manual async race-condition handling every time a form needs an async check.
- **Async validation that's safe by default.** Debounce and a per-field staleness guard are built in — a slow `/api/users/check` call from three keystrokes ago can never overwrite the result of what the user typed after it. See [async-validation.md](./docs/guides/en/async-validation.md).
- **Severity beyond pass/fail.** Non-blocking warnings (`{ severity: 'warning' }`) live in their own `warnings` object, separate from `errors`, so a form can nudge the user without blocking submission.
- **RuleSets for wizards.** Tag checks with `{ ruleSet: 'step2' }` and scope a hook instance to only run a subset — no manual "is this field relevant to the current step" branching in your component.
- **Zero new concepts if you already use `vali-valid`.** Same schema, same error shape, same i18n locales — the hook is a thin React binding over `FormController`, not a parallel validation system.

If you need field arrays with insert/remove/reorder, a `Controller` wrapper for third-party inputs, or form-wide `watch()`, pair `vali-valid`'s schema with [react-hook-form](https://react-hook-form.com/) or [Formik](https://formik.org/) instead and use `useValiValid`'s underlying schema only for the validation rules (there is no official `vali-valid` resolver for either library yet — track [vali-valid on npm](https://www.npmjs.com/package/vali-valid) for updates).

## Installation

```bash
npm install vali-valid-react vali-valid
```

`vali-valid` is a **peer dependency** — install it alongside this package. Minimum version: **4.4.0**.

## Quick start

```tsx
import { useValiValid } from 'vali-valid-react';
import { vv } from 'vali-valid';

const loginSchema = vv.object({
  email: vv.string().required().email(),
  password: vv.string().required().minLength(8),
});

export default function LoginForm() {
  const { form, errors, handleChange, handleBlur, handleSubmit } = useValiValid({
    schema: loginSchema,
    initial: { email: '', password: '' },
    validateOnBlur: true,
  });

  const onSubmit = handleSubmit((values) => console.log('Submit:', values));

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <input
        placeholder="Email"
        value={form.email}
        onChange={(e) => handleChange('email', e.target.value)}
        onBlur={() => handleBlur('email')}
      />
      {errors.email?.map((msg) => <p key={msg}>{msg}</p>)}

      <input
        type="password"
        placeholder="Password"
        value={form.password}
        onChange={(e) => handleChange('password', e.target.value)}
        onBlur={() => handleBlur('password')}
      />
      {errors.password?.map((msg) => <p key={msg}>{msg}</p>)}

      <button type="submit">Login</button>
    </form>
  );
}
```

See the full walkthrough in [docs/guides/en/quickstart.md](./docs/guides/en/quickstart.md).

## Features

### Async validation with built-in race-condition safety

```tsx
username: vv.string().refine(async (v) => (await checkAvailable(v)), 'Username is already taken.'),
```

```tsx
const { isValidating } = useValiValid({ schema, initial, debounceMs: 400 });
```

Debounces the async call and guards the result with a per-field epoch — a stale response for a value the user already changed away from is dropped, never applied. Details: [async-validation.md](./docs/guides/en/async-validation.md).

### RuleSets for multi-step wizards

```tsx
useValiValid({ schema, initial, ruleSets: ['step1'] });
```

Scopes validation to checks tagged `{ ruleSet: 'step1' }` on the schema — untagged checks always run. Construction-time only; switching steps needs a fresh hook instance. Details: [rulesets-wizards.md](./docs/guides/en/rulesets-wizards.md).

### Non-blocking warnings alongside errors

```tsx
const { warnings } = useValiValid({ schema, initial });
// warnings.password = ['Consider using 8+ characters for a stronger password']
```

A `{ severity: 'warning' }` (or `'info'`) check never blocks submission and never appears in `errors` — it shows up in `warnings` instead. Details: [warnings.md](./docs/guides/en/warnings.md).

### Live array-item validation

```tsx
const { validateArrayItem } = useValiValid({ schema: tagsSchema, initial: { tags: [] } });
const itemError = validateArrayItem('tags', 'x'); // check one tag before pushing it
```

Validates one array element against its item schema in isolation — no array-wide `.min()`/`.max()` checks firing on a value that hasn't been committed yet. Details: [array-fields.md](./docs/guides/en/array-fields.md).

## Also included: `useQueryParams`

This package also ships `useQueryParams`, a hook that keeps a `vali-valid` schema in sync with the browser's query string (parses/coerces `window.location.search`, writes back on `setParam`/`setParams`/`reset`, works with React Router via `getSearch`/`navigate` adapters). It's a separate hook from `useValiValid`, not covered by the guides/API docs below (those are scoped to `useValiValid`) — see the npm package page or `src/useQueryParams.ts` for its full options.

## Documentation

📖 **Live docs site:** [vali-valid-docs.netlify.app/docs/adapters/react/guides/quickstart](https://vali-valid-docs.netlify.app/docs/adapters/react/guides/quickstart)

- **Guides**: [live](https://vali-valid-docs.netlify.app/docs/adapters/react/guides/quickstart) · [English](./docs/guides/en/) · [Español](./docs/guides/es/)
- **API reference**: [live](https://vali-valid-docs.netlify.app/docs/adapters/react/api/use-vali-valid) · [English](./docs/api/en/) · [Español](./docs/api/es/)
- [vali-valid core on npm](https://www.npmjs.com/package/vali-valid)
- [GitHub](https://github.com/UBF21/Vali-Valid-React)

## Requirements

| Peer dependency | Minimum version |
|---|---|
| `react` | `16.8.0` |
| `vali-valid` | `4.4.0` |

## Contributing

Issues and PRs welcome at [github.com/UBF21/Vali-Valid-React](https://github.com/UBF21/Vali-Valid-React).

## License

MIT
