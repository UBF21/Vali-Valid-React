# Validación asíncrona

## Escribir una regla asíncrona

Cualquier llamada a `.refine()`/`.superRefine()` con un predicado `async` hace que un campo (y el schema entero) sea asíncrono:

```ts
import { vv } from 'vali-valid';

const registerSchema = vv.object({
  username: vv.string().required().minLength(3).maxLength(20).refine(
    async (value) => {
      const res = await fetch(`/api/users/check?username=${value}`);
      const { available } = await res.json();
      return available; // true = válido, false = inválido
    },
    'Username is already taken.'
  ),
  email: vv.string().required().email(),
});
```

## Aplicar debounce

```tsx
const { form, errors, isValidating, handleChange } = useValiValid({
  schema: registerSchema,
  initial: { username: '', email: '' },
  debounceMs: 400, // espera 400ms después de la última tecla antes de llamar a la regla asíncrona
});
```

```tsx
<input value={form.username} onChange={(e) => handleChange('username', e.target.value)} />
{isValidating && <span>Verificando…</span>}
{errors.username?.map((msg) => <p key={msg}>{msg}</p>)}
```

`debounceMs` solo retrasa a los campos que tienen su propia regla asíncrona. Un campo síncrono en el mismo schema se sigue validando de inmediato — el flag "este schema tiene async en algún lado" cambia *cómo* se valida cada campo internamente (todos los campos pasan por el mismo mecanismo seguro para async una vez que algún campo tiene una regla async), pero no agrega un retraso artificial a un campo que nunca necesitó debounce.

## Por qué es seguro tipear rápido en un campo asíncrono

Cada tecla en un campo asíncrono con debounce programa una nueva llamada de validación y avanza el epoch interno propio de ese campo — un contador que identifica "la N-ésima llamada para este campo específico." Cuando una llamada en curso para un valor más viejo finalmente resuelve, el hook verifica si su epoch sigue siendo el más reciente para ese campo:

- **Sigue vigente** → el resultado se aplica a `errors`/`warnings`.
- **Superado** (el usuario tipeó de nuevo, o corrió `validate()`/`reset()` en el medio) → el resultado se descarta en silencio.

En concreto: tipeá `a`, `ab`, `abc` rápido en un campo de username con `debounceMs: 400`. Solo el timer de debounce de `abc` dispara una request (los dos timers anteriores se cancelan en cada tecla nueva). Si en cambio tenés una red lenta y la request de `ab` por alguna razón sigue en vuelo cuando llega la respuesta de `abc`, la respuesta de `ab` es la que se descarta — el guard rastrea "¿seguís siendo la llamada más reciente para este campo?", no "¿quién resolvió primero?".

Este mismo guard existe en dos niveles:

- **Por campo** — una nueva llamada para el campo X solo supera a la llamada anterior en vuelo del campo X. Editar otro campo nunca cancela ni invalida el chequeo pendiente de este campo.
- **De formulario completo** — llamar a `validate()`, `handleSubmit()`, o `reset()` avanza un epoch global. Cualquier llamada asíncrona a nivel de campo que siga en vuelo en ese momento se descarta, aunque hubiera resuelto a un valor "vigente", porque la operación de formulario completo se considera la fuente de verdad más nueva.

## Fallas de red

Si un validador asíncrono rechaza o excede el tiempo (ver `asyncTimeout`, default `10000`ms), el hook **no** limpia ni sobreescribe el error existente del campo — deja el último resultado conocido tal cual, igual que se maneja un hiccup de red en el resto del hook (`trigger()` incluido). `isValidating` de todas formas vuelve a `false` cuando la llamada termina, para que la UI no se quede mostrando "Verificando…" para siempre.

## Campos watcher dependientes de `.when()`

Si la validez de un campo depende de otro vía `.when()`, cambiar el campo observado revalida también al campo dependiente, usando el snapshot *actual* del formulario en el momento en que el chequeo dependiente realmente corre — no el snapshot de cuando se programó. Si un campo hermano cambia de nuevo durante la ventana de debounce del campo observado, el chequeo dependiente ve los datos más frescos cuando finalmente resuelve, no un snapshot viejo congelado antes.
