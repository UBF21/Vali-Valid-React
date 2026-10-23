# RuleSets for multi-step wizards

## The problem

A wizard form has one schema but only wants a subset of checks to run per step — step 1's fields shouldn't block the user because step 3's required field is still empty.

## Tagging checks with `ruleSet`

`.refine()`/`.superRefine()` accept a `{ ruleSet: '...' }` option. A check with no `ruleSet` always runs, regardless of the hook's configuration; a tagged check only runs when the hook's `ruleSets` option includes that tag.

```ts
import { vv } from 'vali-valid';

const wizardSchema = vv.object({
  // untagged — always validated, every step
  email: vv.string().required().email(),

  // step 1 only
  fullName: vv.string().refine((v) => v.trim().length > 0, 'Full name is required.', { ruleSet: 'step1' }),

  // step 2 only
  shippingAddress: vv.string().refine((v) => v.trim().length > 0, 'Address is required.', { ruleSet: 'step2' }),

  // step 3 only
  cardNumber: vv.string().refine((v) => /^\d{16}$/.test(v), 'Enter a valid 16-digit card number.', { ruleSet: 'step3' }),
});
```

## One hook instance per step

`ruleSets` is a **construction-time-only** option — it's read once when the hook is first called and never re-read on a later render with a different value. This matters: you cannot keep a single `useValiValid` call mounted across all three steps and just change the `ruleSets` array on a step transition and expect it to take effect.

The correct pattern is to remount the hook (and the step's form component) when the step changes, so a fresh `useValiValid({ ruleSets: [...] })` call runs with the new step's tag:

```tsx
function Wizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  return (
    <>
      {/* key forces React to unmount+remount on step change, giving useValiValid a fresh instance */}
      <WizardStep key={step} step={step} onNext={() => setStep((s) => (s + 1) as 1 | 2 | 3)} />
    </>
  );
}

function WizardStep({ step, onNext }: { step: 1 | 2 | 3; onNext: () => void }) {
  const { form, errors, handleChange, validate } = useValiValid({
    schema: wizardSchema,
    initial: { email: '', fullName: '', shippingAddress: '', cardNumber: '' },
    ruleSets: [`step${step}`],
  });

  const goNext = async () => {
    const result = await validate();
    if (Object.values(result).every((e) => !e)) onNext();
  };

  return (
    <div>
      {step === 1 && (
        <input value={form.fullName} onChange={(e) => handleChange('fullName', e.target.value)} />
      )}
      {step === 2 && (
        <input value={form.shippingAddress} onChange={(e) => handleChange('shippingAddress', e.target.value)} />
      )}
      {step === 3 && (
        <input value={form.cardNumber} onChange={(e) => handleChange('cardNumber', e.target.value)} />
      )}
      <button onClick={goNext}>Next</button>
    </div>
  );
}
```

If your wizard needs the form state to survive across steps (not just the validation scope), lift `initial`/the current values to a parent component or external store and pass the latest values back in as `initial` on each step's fresh hook instance — `reset(newInitial)` on mount, or simply constructing with the carried-over `initial`, both work.

## Running every step's rules together

When the wizard is done and you want to validate the *entire* form before final submit, create (or reuse, on the last step) a `useValiValid` instance with no `ruleSets` restriction — untagged checks and every step's tagged checks all run.
