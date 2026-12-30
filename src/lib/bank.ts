// A bank account is always three fields: bank name, account number, account name.
export type Bank = { bank_name: string; account_number: string; account_name: string }

// Reads the three fields from a form. Returns an error message when they are half-filled or the number is wrong.
export function readBank(get: (key: string) => string, required = false): { bank: Bank | null; error?: string } {
  const bank = { bank_name: get('bank_name').trim(), account_number: get('account_number').replace(/[\s-]/g, ''), account_name: get('account_name').trim() }
  const filled = [bank.bank_name, bank.account_number, bank.account_name].filter(Boolean).length
  if (!filled) return required ? { bank: null, error: 'Enter the bank name, account number and account name.' } : { bank: null }
  if (filled < 3) return { bank: null, error: 'Fill in all three: bank name, account number and account name.' }
  if (!/^\d{10}$/.test(bank.account_number)) return { bank: null, error: 'The account number must be 10 digits.' }
  return { bank }
}

export const bankLine = (b: Partial<Bank> | null | undefined) => (b?.bank_name && b.account_number && b.account_name ? `${b.bank_name} · ${b.account_number} · ${b.account_name}` : '')

// A school can keep several accounts (school fees, PTA, excursion…). One is the main account:
// a bill with no account of its own is paid into the main one.
export type Account = Bank & { id: string; label: string; is_main: boolean }
export const ACCOUNT_COLUMNS = 'id, label, bank_name, account_number, account_name, is_main'
export function accountFor(accountId: string | null | undefined, accounts: Account[]): Account | null {
  return accounts.find((a) => a.id === accountId) ?? accounts.find((a) => a.is_main) ?? accounts[0] ?? null
}
