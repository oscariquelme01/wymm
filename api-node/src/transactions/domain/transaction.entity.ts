import { Account } from 'src/accounts/domain/account.entity'
import BaseModel from 'src/db/domain/base.entity'
import { TransactionCategorization } from './transaction-categorization.entity'
import { TransactionGroup } from './transaction-group.entity'

export interface Transaction extends BaseModel {
  /**
   * Signed: money in is positive, money out is negative. What it means for
   * totals (spending, income, excluded) comes from the category, not the sign.
   */
  amount: number
  currency: string
  /** When it happened: value date, else transaction date, else booking date. Used for analytics. */
  date: Date
  /** The bank's text. Read-only: sync owns it. */
  description: string
  /** The user's display name; null shows the description. Sync never touches it. */
  name: string | null
  creditorName?: string
  debtorName?: string
  account: Account
  transactionCategorization: TransactionCategorization
  /** The group this row belongs to, if any (at most one). */
  groupId: string | null
  /** Relation behind `groupId`; loaded by listings. */
  group?: TransactionGroup | null

  // --- Bank snapshot, owned by sync reconciliation ---
  /** Bank id, stable per account when present. Null until the bank provides one. */
  entryReference: string | null
  /** Bank status as last seen, e.g. 'BOOK' or 'PDNG'. */
  bankStatus: string | null
  /** Bank-data fingerprint (see reconciliation/bank-fields.ts). Null only for rows synced before reconciliation existed. */
  fingerprint: string | null
  /** YYYY-MM-DD */
  valueDate: string | null
  /** YYYY-MM-DD */
  bookingDate: string | null
  /** YYYY-MM-DD */
  transactionDate: string | null
  /** Set when a provisional row stops appearing in the bank feed. Hidden from totals; deleted after a grace period. */
  missingSince: Date | null
}
