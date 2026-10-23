# RuleSets para wizards de varios pasos

## El problema

Un formulario tipo wizard tiene un solo schema pero quiere que solo corra un subconjunto de checks por paso — los campos del paso 1 no deberían bloquear al usuario porque el campo requerido del paso 3 todavía está vacío.

## Etiquetar checks con `ruleSet`

`.refine()`/`.superRefine()` aceptan una opción `{ ruleSet: '...' }`. Un check sin `ruleSet` siempre corre, sin importar la configuración del hook; un check etiquetado solo corre cuando la opción `ruleSets` del hook incluye esa etiqueta.

```ts
import { vv } from 'vali-valid';

const wizardSchema = vv.object({
  // sin etiqueta — siempre se valida, en todos los pasos
  email: vv.string().required().email(),

  // solo paso 1
  fullName: vv.string().refine((v) => v.trim().length > 0, 'Full name is required.', { ruleSet: 'step1' }),

  // solo paso 2
  shippingAddress: vv.string().refine((v) => v.trim().length > 0, 'Address is required.', { ruleSet: 'step2' }),

  // solo paso 3
  cardNumber: vv.string().refine((v) => /^\d{16}$/.test(v), 'Enter a valid 16-digit card number.', { ruleSet: 'step3' }),
});
```

## Una instancia del hook por paso

`ruleSets` es una opción **solo de construcción** — se lee una vez cuando el hook se llama por primera vez y nunca se vuelve a leer en un render posterior con un valor distinto. Esto importa: no podés mantener montada una sola llamada a `useValiValid` durante los tres pasos y simplemente cambiar el array `ruleSets` en la transición de paso esperando que tenga efecto.

El patrón correcto es remontar el hook (y el componente del paso) cuando cambia el paso, para que una llamada nueva a `useValiValid({ ruleSets: [...] })` corra con la etiqueta del nuevo paso:

```tsx
function Wizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  return (
    <>
      {/* key fuerza a React a desmontar+remontar al cambiar de paso, dándole a useValiValid una instancia nueva */}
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
      <button onClick={goNext}>Siguiente</button>
    </div>
  );
}
```

Si tu wizard necesita que el estado del formulario sobreviva entre pasos (no solo el alcance de validación), elevá `initial`/los valores actuales a un componente padre o a un store externo y pasá los valores arrastrados como `initial` en la instancia nueva del hook de cada paso — funciona tanto `reset(newInitial)` al montar como simplemente construir con el `initial` ya arrastrado.

## Correr las reglas de todos los pasos juntas

Cuando el wizard termina y querés validar el formulario *completo* antes del envío final, creá (o reusá, en el último paso) una instancia de `useValiValid` sin restricción de `ruleSets` — corren todos los checks sin etiqueta y todos los checks etiquetados de cada paso.
