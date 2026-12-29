import { Account, AccountRole } from '../domain/account.entity'
import { availableOf } from 'src/transactions/domain/tax'
import { Tax } from 'src/transactions/domain/tax-entry.entity'

/** What the API returns for an account (no bank ids or session). */
export type AccountView = {
  id: string
  name: string
  institution: string
  /** Without spaces; null when the bank doesn't send one. */
  iban: string | null
  role: AccountRole | null
  balance: number
  currency: string
  /** The Treasury account's balance minus the tax reserves; null for the others. */
  available: number | null
}

export function toAccountView(
  account: Account,
  reserves: Record<Tax, number>
): AccountView {
  return {
    id: account.id!,
    name: account.name,
    institution: account.institution,
    iban: account.iban,
    role: account.role,
    balance: account.balance,
    currency: account.currency,
    available:
      account.role === 'treasury'
        ? availableOf(account.balance, reserves)
        : null,
  }
}
