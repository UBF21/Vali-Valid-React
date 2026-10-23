# Inicio rápido

## 1. Instalar

```bash
npm install vali-valid-react vali-valid
```

`vali-valid` es una dependencia peer — instalala junto a `vali-valid-react`. Versión mínima: `4.4.0`.

## 2. Definir un schema

`useValiValid` recibe un schema de objeto de `vali-valid` v4, construido con `vv.object({...})`:

```ts
import { vv } from 'vali-valid';

const loginSchema = vv.object({
  email: vv.string().required().email(),
  password: vv.string().required().minLength(8),
});
```

## 3. Llamar al hook

```tsx
import { useValiValid } from 'vali-valid-react';

const { form, errors, handleChange, handleBlur, handleSubmit } = useValiValid({
  schema: loginSchema,
  initial: { email: '', password: '' },
  validateOnBlur: true,
});
```

- `initial` define los valores iniciales de `form`. Se guarda y compara tal cual — sin coerción automática. Si necesitás que el formulario coaccione un input string a número o `Date`, hacelo en el schema con `.transform()`/`coerce.*`, no acá.
- `validateOnBlur: true` significa que un campo se valida cuando el usuario sale de él, no en cada tecla. Dejalo en `false` (el default) para validación en vivo mientras se tipea, o usá `validateOnSubmit: true` para quedarte en silencio hasta el primer intento de envío.

## 4. Conectar el formulario

```tsx
export default function LoginForm() {
  const { form, errors, handleChange, handleBlur, handleSubmit } = useValiValid({
    schema: loginSchema,
    initial: { email: '', password: '' },
    validateOnBlur: true,
  });

  const onSubmit = handleSubmit((values) => {
    console.log('Submit:', values);
  });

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

Algunas cosas a notar:

- `handleChange(field, value)` está tipado contra el output inferido del schema — `handleChange('email', 123)` es un error de compilación si `email` es un campo string.
- `errors[field]` es `undefined` (nunca validado), `null` (válido), o `string[]` (uno o más mensajes) — nunca un string plano.
- `handleSubmit(onSubmit)` devuelve una función que llamás desde el `onSubmit` del formulario. Primero corre la validación completa y solo llama a tu callback `onSubmit` si el resultado es válido.

## 5. Por dónde seguir

- [Validación asíncrona](./async-validation.md) — debounce y seguridad ante respuestas obsoletas para checks del servidor.
- [RuleSets para wizards](./rulesets-wizards.md) — limitar la validación a un formulario de varios pasos.
- [Warnings](./warnings.md) — mensajes no bloqueantes junto a `errors`.
- [Campos de array](./array-fields.md) — validar un item de array antes de confirmarlo.
- [Referencia de API](../../api/es/use-vali-valid.md) — todas las opciones y todos los campos/métodos devueltos.
