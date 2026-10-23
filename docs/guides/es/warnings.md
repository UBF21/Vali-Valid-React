# Warnings — severidad no bloqueante

## Errores vs. warnings

Un check `.refine()`/`.superRefine()` normalmente falla la validación y bloquea el envío. Etiquetarlo con `{ severity: 'warning' }` (o `{ severity: 'info' }`) cambia eso: el check nunca aparece en `errors` y nunca bloquea `handleSubmit()` — en cambio, su mensaje cae en el estado separado `warnings` del hook.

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

handleChange('password', 'eightchar'); // 10 caracteres: pasa el required minLength(8)
// errors.password === null           — sin error bloqueante
// warnings.password === ['Consider using 12+ characters for a stronger password.']
```

Un campo puede tener ambos a la vez — una entrada en `errors.password` de un check y una entrada en `warnings.password` de otro, independientes entre sí, calculadas en el mismo parse.

## Mostrar warnings con estilo distinto

Tratá a `warnings` como una segunda lista de errores de menor severidad — normalmente con estilo de caption o un hint ámbar/amarillo en vez de rojo:

```tsx
<input value={form.password} onChange={(e) => handleChange('password', e.target.value)} />
{errors.password?.map((msg) => (
  <p key={msg} style={{ color: 'crimson' }}>{msg}</p>
))}
{warnings.password?.map((msg) => (
  <p key={msg} style={{ color: 'goldenrod' }}>{msg}</p>
))}
```

## Enviar el formulario solo con warnings

`isValid` y el chequeo de validez de `handleSubmit()` se basan únicamente en `errors` — `warnings` nunca entra en la cuenta. Un formulario con warnings pero sin errores se envía normalmente:

```tsx
const onSubmit = handleSubmit((values) => {
  // se llama igual aunque warnings.password tenga entradas, siempre que errors.password sea null
  api.register(values);
});
```

Si querés mostrar un warning al momento del envío sin bloquear (por ejemplo, un paso de confirmación tipo "¿seguro que querés una contraseña débil?"), leé `warnings` dentro de tu propio callback `onSubmit` — el hook no pausa el envío por vos.

## Cuándo se actualiza `warnings`

Mismo ciclo de vida que `errors`: se completa con `handleChange`/`handleBlur` (el que esté configurado para validar), y con `validate()`/`handleSubmit()` para el formulario completo. `reset()` limpia ambos.
