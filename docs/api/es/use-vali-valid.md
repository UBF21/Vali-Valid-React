# Referencia de API — `useValiValid()`

```ts
function useValiValid<S extends Shape>(
  options: UseValiValidOptions<S>
): UseValiValidReturn<ObjectSchema<S>['_output']>
```

`S` es la forma de los campos del schema (`Record<string, Schema<unknown, any>>`); el hook infiere el tipo de dato del formulario `T` a partir de `ObjectSchema<S>['_output']`.

## Opciones (`UseValiValidOptions<S>`)

| Opción | Tipo | Default | Descripción |
|---|---|---|---|
| `schema` | `ObjectSchema<S>` | requerido | El schema del formulario, construido con `vv.object({...})`. Solo de construcción — cambiar la referencia del schema en un render posterior no tiene efecto; montá una instancia nueva del hook en su lugar. |
| `initial` | `ObjectSchema<S>['_output']` | requerido | Valores iniciales del formulario. Se guardan y comparan tal cual — sin sanitización ni coerción automática. Usá `.transform()`/`coerce.*` en el schema si necesitás coerción al momento de validar. |
| `validateOnBlur` | `boolean` | `false` | Valida un campo cuando pierde el foco (`handleBlur`). |
| `validateOnSubmit` | `boolean` | `false` | Suprime la validación por tecla/blur hasta la primera llamada a `handleSubmit()`; después de eso, la validación corre normalmente en cada cambio. |
| `debounceMs` | `number` | `0` | Retraso de debounce (ms) antes de correr un validador asíncrono, para campos que tienen su propia regla asíncrona. Los campos sin regla asíncrona propia en un schema por lo demás asíncrono siguen validándose sin retraso artificial. |
| `criteriaMode` | `'all' \| 'firstError'` | `'all'` | `'all'` devuelve todas las reglas que fallan por campo como `string[]`; `'firstError'` se detiene en la primera regla que falla. |
| `locale` | `string` | locale global | Override de locale por instancia (p. ej. `'en'`, `'es'`, `'pt'`, `'fr'`, `'de'`). No muta el locale global de `vali-valid`. |
| `ruleSets` | `string[]` | `undefined` (corren todos los checks etiquetados) | Limita la validación a los checks etiquetados con uno de estos valores de `ruleSet` vía la opción `{ ruleSet: '...' }` de `.refine()`/`.superRefine()`. Los checks sin etiqueta siempre corren. **Solo de construcción** — ver [rulesets-wizards.md](../../guides/es/rulesets-wizards.md). |
| `validateOnMount` | `boolean` | `false` | Corre la validación completa (`validate()`) una vez, inmediatamente al montar. |
| `asyncTimeout` | `number` | `10000` | Tiempo límite (ms) para un validador asíncrono. Un validador que lo excede se trata como rechazado — el estado de error existente del campo se deja sin tocar (ver [async-validation.md](../../guides/es/async-validation.md)). |

## Valor de retorno (`UseValiValidReturn<T>`)

### Estado

| Propiedad | Tipo | Descripción |
|---|---|---|
| `form` | `T` | Valores actuales del formulario. |
| `errors` | `FormErrors<T>` = `{ [K in keyof T]?: string[] \| null }` | Estado de error por campo. `undefined` = nunca validado, `null` = válido actualmente, `string[]` = uno o más mensajes de error. |
| `warnings` | `Partial<Record<keyof T, string[]>>` | Mensajes no bloqueantes por campo (severidad `'warning'`/`'info'`) del mismo parse que produjo `errors`. Un campo puede aparecer en ambos de forma independiente. `undefined`/`[]` significa sin warnings para ese campo. |
| `isValid` | `boolean` | `true` cuando el error de cada campo validado es `null` o el campo nunca se validó. |
| `isValidating` | `boolean` | `true` mientras cualquier validación asíncrona (con debounce, en vuelo, o un `validate()` de formulario completo) está pendiente. |
| `isSubmitted` | `boolean` | `true` después de la primera llamada a `handleSubmit()`, hasta `reset()`. |
| `isSubmitting` | `boolean` | `true` mientras una llamada a `handleSubmit()` se está ejecutando activamente (evita que un doble click vuelva a disparar el envío). |
| `submitCount` | `number` | Cantidad de veces que corrió `handleSubmit()`. |
| `touchedFields` | `Set<keyof T>` | Campos que el usuario dejó de foco al menos una vez (se llamó `handleBlur` sobre ellos). |
| `dirtyFields` | `Set<keyof T>` | Campos cuyo valor actual difiere del valor inicial, por igualdad de referencia (no igualdad profunda — asignar un objeto/array/Date nuevo pero profundamente igual sigue marcando el campo como dirty). |

### Métodos

| Método | Firma | Descripción |
|---|---|---|
| `handleChange` | `<K extends keyof T>(field: K, value: T[K]) => void` | Actualiza el valor de un campo (tipado contra el tipo propio del campo) y lo marca dirty. Dispara validación para ese campo (y cualquier campo watcher dependiente vía `.when()`) a menos que `validateOnBlur` o `validateOnSubmit` (antes del primer submit) lo suprima. |
| `handleBlur` | `(field: keyof T) => void` | Marca un campo como touched. Dispara validación para ese campo si `validateOnBlur` es true, o si `validateOnSubmit` es true y el formulario ya se envió una vez. |
| `validate` | `() => Promise<FormErrors<T>>` | Corre la validación completa (síncrona + asíncrona) sobre todos los campos, actualiza `errors`/`warnings`, y devuelve el `FormErrors<T>` resultante. Una llamada posterior a `validate()`/`reset()` iniciada antes de que esta resuelva la supera — el resultado de esta llamada se descarta si queda obsoleto. |
| `reset` | `(initial?: Partial<T>) => void` | Resetea `form` al `initial` original del hook (combinado con los overrides del argumento opcional `initial`), limpia `errors`/`warnings`/`touchedFields`/`dirtyFields`/estado de envío, y cancela cualquier validación asíncrona en vuelo. |
| `handleSubmit` | `(onSubmit: (form: T) => void \| Promise<void>) => (e?: Event) => Promise<void>` | Devuelve un event handler: llama a `e.preventDefault()` si se pasa `e`, evita el doble envío, corre `validate()`, y llama a `onSubmit` con un snapshot de `form` tomado *antes* de que empiece la validación — solo si el resultado de la validación es válido. Un error lanzado desde `onSubmit` o desde el propio `validate()` se propaga al llamador; no se traga. |
| `setServerErrors` | `(errors: Partial<FormErrors<T>>) => void` | Combina los errores dados con `errors`, sobreescribiendo solo los campos provistos. Usar después de una falla de validación del servidor (p. ej. HTTP 422). |
| `setValues` | `(values: Partial<T>) => void` | Establece uno o más valores de campo de forma programática, marca cada uno dirty, y dispara validación para cada uno (sujeto a la misma supresión `validateOnBlur`/`validateOnSubmit` que `handleChange`). |
| `trigger` | `(field?: keyof T) => Promise<FormErrors<T>>` | Valida manualmente un campo (o todos los campos, si se llama sin argumento — equivalente a `validate()`). Devuelve el `FormErrors<T>` actualizado. Si el validador asíncrono del campo rechaza o excede el tiempo, el error existente de ese campo se deja tal cual (representado internamente como `undefined`, no limpiado) en vez de sobreescribirse. |
| `clearErrors` | `(field?: keyof T) => void` | Pone el error de un campo en `null` (válido), o limpia el error de todos los campos a `{}` si se llama sin argumento. No afecta a `warnings`. |
| `getValues` | `() => T` | Devuelve un clon profundo del estado actual del formulario — se puede mutar sin afectar a `form`. |
| `fieldMeta` | `(field: keyof T) => Record<string, unknown> \| undefined` | Devuelve lo que se haya pasado a la llamada `.meta({...})` de ese campo en el schema, o `undefined` si el campo nunca llamó a `.meta()`. Útil para auto-renderizar un label/placeholder/widget desde el schema en vez de hardcodearlo en el JSX. |
| `validateArrayItem` | `(field: keyof T, value: unknown) => string[] \| null` | Valida `value` contra el schema de item de array de `field` de forma aislada — no corre las reglas propias del array `.min()`/`.max()`/`.arrayUnique()`. Devuelve `null` si es válido, o los mensajes de error del item. **Lanza una excepción** si `field` no es un campo `vv.array()`. |
| `validateArrayItemAsync` | `(field: keyof T, value: unknown) => Promise<string[] \| null>` | Contraparte asíncrona de `validateArrayItem` para un schema de item con sus propias reglas asíncronas. Misma aislación y mismo comportamiento de excepción. |

## Definiciones de tipos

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

## Breaking changes vs. el hook basado en v3 (1.x)

- El schema es un `vv.object({...})` construido con la API schema-first de `vali-valid` v4, no un array de `FieldValidationConfig`.
- No hay sanitización automática de valores por campo — `form`/`dirtyFields` siempre contienen valores crudos. Usá `.transform()`/`coerce.*` en el schema para coerción, aplicada solo al momento de validar.
- La mutación dinámica de reglas (`addFieldValidation`/`removeFieldValidation`/`setFieldValidations`/`clearFieldValidations`) desapareció — las reglas de validación de un campo son fijas durante la vida del schema. Usá `.when()` para validación condicional en su lugar.
