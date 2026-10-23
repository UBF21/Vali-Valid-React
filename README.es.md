# vali-valid-react

Hook de React para [vali-valid](https://www.npmjs.com/package/vali-valid) v4 — validación de formularios schema-first, construido sobre `FormController`, el núcleo de `vali-valid/form` agnóstico de framework.

[![npm](https://img.shields.io/npm/v/vali-valid-react)](https://www.npmjs.com/package/vali-valid-react)
[![license](https://img.shields.io/npm/l/vali-valid-react)](LICENSE)

[🇬🇧 English](./README.md) | 🇪🇸 Español

---

## Por qué este adaptador

`useValiValid` es un adaptador del motor de validación, no una librería de formularios completa — no gestiona registro de campos, arrays como concepto de primera clase, ni un API tipo `Controller` con render-props como react-hook-form. Lo que sí te da:

- **Un solo schema, sin código de pegamento.** Definís las reglas una vez con `vv.object({...})` y obtenés `form`/`errors`/`handleChange`/`handleSubmit` ya conectados — sin armar a mano `useState` + `useEffect` + manejo manual de condiciones de carrera cada vez que un formulario necesita una validación asíncrona.
- **Validación asíncrona segura por defecto.** Debounce y un guard de staleness por campo vienen incluidos — una respuesta lenta de `/api/users/check` de tres teclas atrás nunca puede sobreescribir el resultado de lo que el usuario tipeó después. Ver [async-validation.md](./docs/guides/es/async-validation.md).
- **Severidad más allá de pasa/no pasa.** Las advertencias no bloqueantes (`{ severity: 'warning' }`) viven en su propio objeto `warnings`, separado de `errors`, para que un formulario pueda avisar sin bloquear el envío.
- **RuleSets para wizards.** Etiquetá checks con `{ ruleSet: 'step2' }` y limitá una instancia del hook a correr solo ese subconjunto — sin ramificar a mano "¿este campo aplica al paso actual?" en el componente.
- **Cero conceptos nuevos si ya usás `vali-valid`.** Mismo schema, misma forma de error, mismos locales de i18n — el hook es un binding delgado de React sobre `FormController`, no un sistema de validación paralelo.

Si necesitás arrays de campos con insertar/quitar/reordenar, un wrapper `Controller` para inputs de terceros, o `watch()` a nivel de formulario, combiná el schema de `vali-valid` con [react-hook-form](https://react-hook-form.com/) o [Formik](https://formik.org/) y usá solo el schema de `useValiValid` como fuente de las reglas de validación (todavía no hay un resolver oficial de `vali-valid` para ninguna de las dos — seguí las actualizaciones en [vali-valid en npm](https://www.npmjs.com/package/vali-valid)).

## Instalación

```bash
npm install vali-valid-react vali-valid
```

`vali-valid` es una **dependencia peer** — instalala junto a este paquete. Versión mínima: **4.4.0**.

## Inicio rápido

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

Guía paso a paso completa en [docs/guides/es/quickstart.md](./docs/guides/es/quickstart.md).

## Features

### Validación asíncrona sin condiciones de carrera

```tsx
username: vv.string().refine(async (v) => (await checkAvailable(v)), 'Username is already taken.'),
```

```tsx
const { isValidating } = useValiValid({ schema, initial, debounceMs: 400 });
```

Aplica debounce a la llamada asíncrona y protege el resultado con un epoch por campo — una respuesta obsoleta para un valor que el usuario ya cambió se descarta, nunca se aplica. Detalle: [async-validation.md](./docs/guides/es/async-validation.md).

### RuleSets para wizards de varios pasos

```tsx
useValiValid({ schema, initial, ruleSets: ['step1'] });
```

Limita la validación a los checks etiquetados `{ ruleSet: 'step1' }` en el schema — los checks sin etiqueta siempre corren. Es una opción de construcción (no reactiva); cambiar de paso necesita una instancia nueva del hook. Detalle: [rulesets-wizards.md](./docs/guides/es/rulesets-wizards.md).

### Advertencias no bloqueantes junto a los errores

```tsx
const { warnings } = useValiValid({ schema, initial });
// warnings.password = ['Consider using 8+ characters for a stronger password']
```

Un check `{ severity: 'warning' }` (o `'info'`) nunca bloquea el envío y nunca aparece en `errors` — aparece en `warnings`. Detalle: [warnings.md](./docs/guides/es/warnings.md).

### Validación en vivo de un item de array

```tsx
const { validateArrayItem } = useValiValid({ schema: tagsSchema, initial: { tags: [] } });
const itemError = validateArrayItem('tags', 'x'); // valida un tag antes de agregarlo
```

Valida un elemento del array contra su schema de item de forma aislada — sin disparar los checks `.min()`/`.max()` del array completo sobre un valor que todavía no se confirmó. Detalle: [array-fields.md](./docs/guides/es/array-fields.md).

## También incluido: `useQueryParams`

Este paquete también incluye `useQueryParams`, un hook que mantiene un schema de `vali-valid` sincronizado con el query string del navegador (parsea/coacciona `window.location.search`, escribe de vuelta en `setParam`/`setParams`/`reset`, funciona con React Router vía adaptadores `getSearch`/`navigate`). Es un hook separado de `useValiValid`, no cubierto por las guías/referencia de API de abajo (ambas están enfocadas en `useValiValid`) — ver la página del paquete en npm o `src/useQueryParams.ts` para sus opciones completas.

## Documentación

- **Guías**: [English](./docs/guides/en/) · [Español](./docs/guides/es/)
- **Referencia de API**: [English](./docs/api/en/) · [Español](./docs/api/es/)
- [vali-valid core en npm](https://www.npmjs.com/package/vali-valid)
- [GitHub](https://github.com/UBF21/Vali-Valid-React)

## Requisitos

| Dependencia peer | Versión mínima |
|---|---|
| `react` | `16.8.0` |
| `vali-valid` | `4.4.0` |

## Contribuir

Issues y PRs son bienvenidos en [github.com/UBF21/Vali-Valid-React](https://github.com/UBF21/Vali-Valid-React).

## Licencia

MIT
