# Campos de array — validar un item a la vez

## El problema

Un campo `vv.array(...)` tiene dos tipos de reglas: checks sobre cada **item** (`vv.array(vv.string().minLength(2))`) y checks sobre el **array completo** (`.min(3)`, `.max(10)`, `.arrayUnique()`). Una UI de tag-input / lista dinámica normalmente quiere validar lo que el usuario está a punto de agregar — el item — *antes* de confirmarlo, sin que disparen los checks a nivel de array sobre un array que todavía no tiene el item nuevo.

`validateArrayItem()` y `validateArrayItemAsync()` resuelven exactamente esto: validan un valor candidato contra el schema de item del campo de forma aislada, sin tocar nunca las reglas de nivel array `.min()`/`.max()`/`.arrayUnique()`.

## Validación síncrona de un item

```ts
import { vv } from 'vali-valid';

const tagsSchema = vv.object({
  tags: vv.array(vv.string().minLength(2).maxLength(20)).min(3, 'Need at least 3 tags').arrayUnique(),
});
```

```tsx
function TagInput() {
  const { form, handleChange, validateArrayItem } = useValiValid({
    schema: tagsSchema,
    initial: { tags: [] as string[] },
  });

  const [draft, setDraft] = useState('');
  const draftError = validateArrayItem('tags', draft); // null incluso con draft vacío-pero-no-tocado; llamar solo cuando haya algo que chequear

  const addTag = () => {
    if (validateArrayItem('tags', draft) !== null) return; // guardia también en el momento de confirmar
    handleChange('tags', [...form.tags, draft]);
    setDraft('');
  };

  return (
    <div>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} />
      {draft && draftError?.map((msg) => <p key={msg}>{msg}</p>)}
      <button onClick={addTag}>Agregar tag</button>
      <ul>{form.tags.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}
```

Notá que `validateArrayItem('tags', draft)` solo chequea `minLength(2)`/`maxLength(20)` sobre el string individual — nunca evalúa `.min(3 tags)` ni `.arrayUnique()` contra el array `form.tags` ya confirmado, porque esas son reglas de nivel array, no de nivel item.

## Validación asíncrona de un item

Si el schema del item tiene a su vez una regla asíncrona (por ejemplo, chequear un tag contra una lista negra del servidor), usá `validateArrayItemAsync()` en su lugar — misma aislación, pero devuelve una `Promise<string[] | null>`:

```ts
const tagsSchema = vv.object({
  tags: vv.array(
    vv.string().minLength(2).refine(async (v) => !(await isBannedTag(v)), 'This tag is not allowed.')
  ).min(1),
});
```

```tsx
const { validateArrayItemAsync } = useValiValid({ schema: tagsSchema, initial: { tags: [] } });

const checkDraft = async (value: string) => {
  const error = await validateArrayItemAsync('tags', value);
  setDraftError(error); // null = válido
};
```

## Error si el campo no es un array

Ambas funciones lanzan una excepción si `field` no corresponde a un schema `vv.array()` — esto es un error de programación (nombre de campo equivocado, o el schema cambió sin que lo notes), no una falla de validación, así que no se traga en silencio como sí pasa con una llamada fallida de un validador asíncrono.
