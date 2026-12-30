import type { Bank } from '@/lib/bank'

// The three bank account boxes, used wherever an account is entered.
export function BankFields({ id, value, required }: { id: string; value?: Partial<Bank> | null; required?: boolean }) {
  return (
    <div className="row">
      <div><label htmlFor={`${id}-bn`}>Bank name</label><input id={`${id}-bn`} name="bank_name" type="text" defaultValue={value?.bank_name ?? ''} required={required} autoComplete="off" /></div>
      <div><label htmlFor={`${id}-an`}>Account number</label><input id={`${id}-an`} name="account_number" type="text" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} title="10 digits" defaultValue={value?.account_number ?? ''} required={required} autoComplete="off" /></div>
      <div><label htmlFor={`${id}-am`}>Account name</label><input id={`${id}-am`} name="account_name" type="text" defaultValue={value?.account_name ?? ''} required={required} autoComplete="off" /></div>
    </div>
  )
}
