# Array fields — validating one item at a time

## The problem

A `vv.array(...)` field has two kinds of rules: checks on each **item** (`vv.array(vv.string().minLength(2))`) and checks on the **array as a whole** (`.min(3)`, `.max(10)`, `.arrayUnique()`). A tag-input / dynamic-list UI usually wants to validate what the user is about to add — the item — *before* committing it, without the whole-array checks firing on an array that doesn't have the new item yet.

`validateArrayItem()` and `validateArrayItemAsync()` solve exactly this: they validate a candidate value against the field's item schema in isolation, never touching the array-level `.min()`/`.max()`/`.arrayUnique()` rules.

## Sync item validation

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
  const draftError = validateArrayItem('tags', draft); // null while draft is empty-but-untouched too — call only once there's something to check

  const addTag = () => {
    if (validateArrayItem('tags', draft) !== null) return; // guard the commit itself too
    handleChange('tags', [...form.tags, draft]);
    setDraft('');
  };

  return (
    <div>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} />
      {draft && draftError?.map((msg) => <p key={msg}>{msg}</p>)}
      <button onClick={addTag}>Add tag</button>
      <ul>{form.tags.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}
```

Note that `validateArrayItem('tags', draft)` only checks `minLength(2)`/`maxLength(20)` on the single string — it never evaluates `.min(3 tags)` or `.arrayUnique()` against the committed `form.tags` array, because those are array-level rules, not item-level ones.

## Async item validation

If the item schema itself has an async rule (e.g. checking a tag against a server-side denylist), use `validateArrayItemAsync()` instead — same isolation, but returns a `Promise<string[] | null>`:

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
  setDraftError(error); // null = valid
};
```

## Error if the field isn't an array

Both functions throw if `field` doesn't correspond to a `vv.array()` schema — this is a programmer error (wrong field name, or the schema changed under you), not a validation failure, so it's not swallowed the way a failed async validator call is.
