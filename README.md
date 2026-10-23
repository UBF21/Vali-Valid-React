# vali-valid-react

React hooks for [vali-valid](https://www.npmjs.com/package/vali-valid) v4 — `useValiValid` for form validation (schema-first, built on `vali-valid/form`'s `FormController`) and `useQueryParams` for syncing a schema with the URL query string.

[![npm](https://img.shields.io/npm/v/vali-valid-react)](https://www.npmjs.com/package/vali-valid-react)
[![license](https://img.shields.io/npm/l/vali-valid-react)](LICENSE)

---

## Installation

```bash
npm install vali-valid-react vali-valid
```

> **Note:** `vali-valid` must be version **≥ 4.4.0**.

> **Breaking change vs. 1.x:** this release targets `vali-valid` v4's schema-first API
> (`vv.object({...})`), not the v3 array-of-rules API (`validations: [...]`,
> `rule().build()`). There is no automatic per-field value sanitization anymore (`form` always
> holds raw values), and dynamic rule mutation (`addFieldValidation`/`removeFieldValidation`/
> `setFieldValidations`/`clearFieldValidations`) is gone — use `.when()` on the schema for
> conditional validation instead.

---

## `useValiValid` — form validation

Built on top of [`vali-valid/form`'s `FormController`](https://www.npmjs.com/package/vali-valid#formcontroller) — the framework-agnostic form state/validation binding every satellite adapter (`vali-valid-react`, `-vue`, `-svelte`, `-angular`) consumes. `useValiValid` wraps a `FormController` instance internally and adds React state/effects around it (per-field async debouncing, touched/dirty tracking, submit lifecycle); it isn't exposed directly here — if you need it without React, import it from `vali-valid/form` in the core package instead.

### Quick start

```tsx
import { useValiValid } from 'vali-valid-react';
import { vv } from 'vali-valid';

interface LoginForm {
  email: string;
  password: string;
}

const loginSchema = vv.object({
  email: vv.string().required().email(),
  password: vv.string().required().minLength(8),
});

export default function LoginForm() {
  const { form, errors, handleChange, handleSubmit } = useValiValid<LoginForm>({
    schema: loginSchema,
    initial: { email: '', password: '' },
  });

  const onSubmit = handleSubmit((values) => console.log('Submit:', values));

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div>
        <input
          placeholder="Email"
          value={form.email}
          onChange={(e) => handleChange('email', e.target.value)}
        />
        {errors.email?.map((msg) => <p key={msg} style={{ color: 'red' }}>{msg}</p>)}
      </div>

      <div>
        <input
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={(e) => handleChange('password', e.target.value)}
        />
        {errors.password?.map((msg) => <p key={msg} style={{ color: 'red' }}>{msg}</p>)}
      </div>

      <button type="submit">Login</button>
    </form>
  );
}
```

### Async validation

Use `.refine(async (value) => ...)` for server-side checks like username availability. The hook sets `isValidating` to `true` while the async rule is pending, and debounces it via `debounceMs`.

```tsx
import { useValiValid } from 'vali-valid-react';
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
  password: vv.string().required().minLength(8),
});

export default function RegisterForm() {
  const { form, errors, isValidating, handleChange, handleSubmit } = useValiValid({
    schema: registerSchema,
    initial: { username: '', email: '', password: '' },
    debounceMs: 400, // debounce async validators to avoid a request per keystroke
  });

  const onSubmit = handleSubmit((values) => console.log('Submit:', values));

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div>
        <input
          placeholder="Username"
          value={form.username}
          onChange={(e) => handleChange('username', e.target.value)}
        />
        {isValidating && <span>Checking…</span>}
        {errors.username?.map((msg) => <p key={msg} style={{ color: 'red' }}>{msg}</p>)}
      </div>
      {/* email and password fields… */}
      <button type="submit">Register</button>
    </form>
  );
}
```

### Conditional validation — `.when()`

Dynamic rule mutation (`addFieldValidation`, etc.) is gone in v4 — express conditional fields directly on the schema instead:

```tsx
const schema = vv.object({
  country: vv.string().required(),
  state: vv.string().when('country', { is: 'US', then: vv.string().required() }),
});
```

### i18n — runtime locale switching

`vali-valid` ships with built-in error messages in **EN, ES, PT, FR and DE**. Pass a per-instance `locale` to the hook, or call `setLocale()` on the core package to change the global default.

```tsx
import { useValiValid } from 'vali-valid-react';
import { vv } from 'vali-valid';

const schema = vv.object({
  name: vv.string().required().minLength(3),
  email: vv.string().required().email(),
});

export default function I18nForm() {
  const { form, errors, handleChange, validate } = useValiValid({
    schema,
    initial: { name: '', email: '' },
    locale: 'es', // per-instance override — does not mutate the global locale
  });

  return (
    <div>
      <input placeholder="Name" value={form.name} onChange={(e) => handleChange('name', e.target.value)} />
      {errors.name?.map((msg) => <p key={msg}>{msg}</p>)}

      <input placeholder="Email" value={form.email} onChange={(e) => handleChange('email', e.target.value)} />
      {errors.email?.map((msg) => <p key={msg}>{msg}</p>)}

      <button onClick={() => validate()}>Validate</button>
    </div>
  );
}
```

### criteriaMode

Control whether all failing rules are returned or only the first one per field.

```tsx
// Default: 'all' — all failing rules returned as string[]
// 'firstError' — only the first failing rule returned

const { errors } = useValiValid({
  schema: vv.object({ password: vv.string().required().minLength(8) }),
  initial: { password: '' },
  criteriaMode: 'firstError', // stops at the first failing rule
});
```

### Server-side errors

After a form submission that returns a 422 from the API, merge server errors directly into the hook state:

```tsx
const { setServerErrors } = useValiValid({ schema, initial });

const onSubmit = async (values: typeof initial) => {
  const res = await api.register(values);
  if (res.status === 422) {
    setServerErrors({
      email: ['Email is already in use.'],
      username: ['Username is reserved.'],
    });
  }
};
```

### Field metadata — `fieldMeta()`

Auto-render a label/placeholder/widget for a field from whatever was passed to its `.meta({...})` call on the schema, without reaching into schema internals:

```tsx
const schema = vv.object({
  email: vv.string().required().email().meta({ label: 'Email', widget: 'email' }),
});

const { fieldMeta } = useValiValid({ schema, initial: { email: '' } });
const meta = fieldMeta('email'); // { label: 'Email', widget: 'email' }
```

### Array item validation — `validateArrayItem()` / `validateArrayItemAsync()`

Validate one array element in isolation — e.g. live feedback on an "add tag" input before it's pushed into the array — without triggering the whole array's own `.min()`/`.max()`/`.arrayUnique()` checks (those only make sense once the item is actually committed):

```tsx
const tagsSchema = vv.object({
  tags: vv.array(vv.string().minLength(2)).min(3, 'Need at least 3 tags'),
});

const { validateArrayItem, validateArrayItemAsync } = useValiValid({
  schema: tagsSchema,
  initial: { tags: [] },
});

const itemError = validateArrayItem('tags', 'x'); // ['The field must have at least 2 characters.']
// validateArrayItemAsync('tags', value) for an item schema with async rules
```

Throws if `field` isn't a `vv.array()` field.

### Severity warnings — `warnings`

A `.refine()`/`.superRefine()` check tagged `{ severity: 'warning' }` (or `'info'`) never blocks validation — it's excluded from `errors` entirely — but it still shows up in the hook's `warnings` state, split from `errors` by `FormController.validateFieldWithWarnings()`/`.validateFieldWithWarningsAsync()` in a single parse. Updated on every `handleChange`/`handleBlur` that validates, and on `validate()`/`handleSubmit()` for the whole form:

```tsx
const schema = vv.object({
  password: vv.string().required().refine(
    (v) => v.length >= 8,
    'Consider using 8+ characters for a stronger password',
    { severity: 'warning' }
  ),
});

const { warnings, handleChange } = useValiValid({ schema, initial: { password: '' } });
handleChange('password', 'short');
// warnings.password === ['Consider using 8+ characters for a stronger password']
// errors.password is unaffected — a warning never blocks submission
```

### Scoped validation — `ruleSets`

Restrict validation to checks tagged with one of the given `ruleSet` values (via `.refine()`'s/`.superRefine()`'s `{ ruleSet: '...' }` option) — e.g. a multi-step wizard that only wants the current step's checks to fire. Untagged checks always run regardless of this setting:

```tsx
const schema = vv.object({
  email: vv.string().required().email(),
  plan: vv.string().refine((v) => v !== '', 'Pick a plan', { ruleSet: 'step2' }),
});

const { errors } = useValiValid({ schema, initial: { email: '', plan: '' }, ruleSets: ['step1'] });
// plan's check is skipped — it's tagged 'step2'
```

### `useValiValid` options

| Option | Type | Default | Description |
|---|---|---|---|
| `schema` | `ObjectSchema<S>` | required | The form's schema — built with `vv.object({...})` |
| `initial` | `ObjectSchema<S>['_output']` | required | Initial form values (stored as-is, no sanitization) |
| `locale` | `string` | global locale | Per-instance locale override (`'en'`, `'es'`, `'pt'`, `'fr'`, `'de'`) |
| `criteriaMode` | `'all' \| 'firstError'` | `'all'` | Return all errors or stop at first |
| `ruleSets` | `string[]` | undefined (all run) | Restrict validation to checks tagged with one of these `ruleSet` values |
| `validateOnMount` | `boolean` | `false` | Run full validation immediately on mount |
| `validateOnBlur` | `boolean` | `false` | Validate a field when it loses focus |
| `validateOnSubmit` | `boolean` | `false` | Suppress per-keystroke validation until first submit |
| `debounceMs` | `number` | `0` | Debounce delay for async validators (ms) |
| `asyncTimeout` | `number` | `10000` | Timeout for async validators (ms) |

### `useValiValid` return value

| Property / Method | Type | Description |
|---|---|---|
| `form` | `T` | Current form values |
| `errors` | `FormErrors<T>` (`{ [K in keyof T]?: string[] \| null }`) | Current validation errors per field |
| `warnings` | `Partial<Record<keyof T, string[]>>` | Non-blocking (`'warning'`/`'info'`-severity) messages per field, from the same parse as `errors` |
| `isValid` | `boolean` | `true` when all validated fields are null (valid) or untouched |
| `isValidating` | `boolean` | `true` while async validation is in progress |
| `isSubmitted` | `boolean` | `true` after the first `handleSubmit()` call |
| `isSubmitting` | `boolean` | `true` while `handleSubmit()` is executing |
| `submitCount` | `number` | Number of times `handleSubmit()` has been called |
| `touchedFields` | `Set<keyof T>` | Fields the user has blurred at least once |
| `dirtyFields` | `Set<keyof T>` | Fields whose value differs from the initial value |
| `handleChange(field, value)` | `void` | Update a field value and optionally trigger validation |
| `handleBlur(field)` | `void` | Mark a field as touched and optionally trigger blur validation |
| `validate()` | `Promise<FormErrors<T>>` | Run full validation (sync + async) on all fields |
| `reset(initial?)` | `void` | Reset form to initial values and clear all errors/state |
| `handleSubmit(onSubmit)` | `(e?) => Promise<void>` | Wraps a submit handler: validates first, calls handler only if valid |
| `setServerErrors(errors)` | `void` | Merge server-side errors into the error state |
| `setValues(values)` | `void` | Programmatically set one or more field values |
| `trigger(field?)` | `Promise<FormErrors<T>>` | Manually trigger validation for a field or all fields |
| `clearErrors(field?)` | `void` | Clear one field's error (or all errors) |
| `getValues()` | `T` | Deep clone of the current form state |
| `fieldMeta(field)` | `Record<string, unknown> \| undefined` | Whatever was passed to that field's `.meta({...})` call, or `undefined` if it never called `.meta()` |
| `validateArrayItem(field, value)` | `string[] \| null` | Validates one array element against `field`'s item schema in isolation, without the whole array's own `.min()`/`.max()`/`.arrayUnique()` checks. Throws if `field` isn't a `vv.array()` field |
| `validateArrayItemAsync(field, value)` | `Promise<string[] \| null>` | Async counterpart of `validateArrayItem()` for an item schema with async rules |

---

## `useQueryParams` — URL query-string sync

Keeps a `vali-valid` schema in sync with the browser's query string: parses and coerces `window.location.search` on read (implicit string→number/boolean/Date coercion via `vali-valid/queryparams`, applied internally — pass a plain `vv.object({...})`, never pre-wrap it), and writes back to the URL on `setParam`/`setParams`/`reset`.

### Quick start

```tsx
import { useQueryParams } from 'vali-valid-react';
import { vv } from 'vali-valid';

const searchSchema = vv.object({
  page: vv.number().int().default(1),
  q: vv.string().optional(),
  tags: vv.array(vv.string()).optional(),
});

export default function SearchPage() {
  const { params, setParam, reset } = useQueryParams({ schema: searchSchema });

  return (
    <div>
      <input value={params.q ?? ''} onChange={(e) => setParam('q', e.target.value)} />
      <button onClick={() => setParam('page', (params.page ?? 1) + 1)}>Next page</button>
      <button onClick={reset}>Reset filters</button>
    </div>
  );
}
```

Framework-agnostic by default — uses the native History API (`history.pushState`/`replaceState`, plus a `popstate` listener for back/forward navigation). No router dependency required.

### React Router integration

Pass `getSearch`/`navigate` adapter functions to defer URL reads/writes to your router instead of `window.location`/`history`:

```tsx
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryParams } from 'vali-valid-react';

const location = useLocation();
const navigate = useNavigate();

const { params, setParam } = useQueryParams({
  schema: searchSchema,
  getSearch: () => location.search,
  navigate: (search, { replace }) => navigate({ search }, { replace }),
});
```

In adapter mode, `useQueryParams` does not track its own state or listen for `popstate` — it re-derives `params`/`errors` on every render from `getSearch()`, trusting that the router's own navigation already re-renders the component.

### `useQueryParams` options

| Option | Type | Default | Description |
|---|---|---|---|
| `schema` | `ObjectSchema<S>` | required | A plain `vv.object({...})` — wrapped with `queryParams()` internally. Keep the reference stable (module-level or memoized) |
| `repeatedKeyStrategy` | `'last' \| 'first' \| 'all'` | `'last'` | How a scalar field fed the same query key twice (`?sort=asc&sort=desc`) is resolved — forwarded to the core's `queryParams()`. `array()`-typed fields always receive every value regardless |
| `push` | `boolean` | `false` | Use `history.pushState`/`navigate(..., { replace: false })` instead of replace |
| `getSearch` | `() => string` | — | Router-adapter override: read the query string from somewhere other than `window.location.search` |
| `navigate` | `(search, { replace }) => void` | — | Router-adapter override: write via the router's own navigation. Required when `getSearch` is provided |

### `useQueryParams` return value

| Property / Method | Type | Description |
|---|---|---|
| `params` | `T` | Parsed, typed query params. `{}` whenever the current query string fails validation |
| `errors` | `FormErrors<T>` | Per-field error state |
| `isValid` | `boolean` | `true` when the current query string parses successfully |
| `setParam(key, value)` | `void` | Updates one param. `undefined` removes it from the URL |
| `setParams(values)` | `void` | Updates several params in one navigation/history entry |
| `reset()` | `void` | Removes every param this schema manages — params it doesn't own are left untouched |

---

## Requirements

| Peer dependency | Minimum version |
|---|---|
| `react` | `16.8.0` |
| `vali-valid` | `4.4.0` |

---

## Links

- [Documentation](https://vali-valid.dev/hook-api)
- [vali-valid core on npm](https://www.npmjs.com/package/vali-valid)
- [GitHub](https://github.com/UBF21/Vali-Valid-React)

---

## License

MIT
