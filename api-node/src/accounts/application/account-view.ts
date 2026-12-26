import { Account, AccountRole } from '../domain/account.entity'

/** What the API returns for an account (no bank ids, IBAN or session). */
export type AccountView = {
  id: string
  name: string
  institution: string
  role: AccountRole | null
  balance: number
  currency: string
  /** Spendable balance; null when it isn't computed. */
  available: number | null
}

export function toAccountView(account: Account): AccountView {
  return {
    id: account.id!,
    name: account.name,
    institution: account.institution,
    role: account.role,
    balance: account.balance,
    currency: account.currency,
    // TODO: for the treasury account this becomes balance − VAT − IRPF
    // reserves once reserves exist. Other accounts stay null.
    available: null,
  }
}
