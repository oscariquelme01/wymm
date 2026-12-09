import BaseModel from 'src/db/domain/base.entity'
import { Category } from 'src/categories/domain/category.entity'

/** 'user': grouped by hand. 'transfer': both legs of a transfer, detected automatically. */
export type TransactionGroupSource = 'user' | 'transfer'
export const TRANSACTION_GROUP_SOURCES: TransactionGroupSource[] = [
  'user',
  'transfer',
]

/**
 * Transactions that belong together: a dinner and the Bizums paying it back,
 * a purchase and its refund, the two legs of a transfer. Counts as one unit
 * in totals, on its main transaction's date, in the group's category.
 */
export interface TransactionGroup extends BaseModel {
  name: string | null
  /** Members follow this category while grouped; null = unreviewed. */
  categoryId: string | null
  /**
   * The main transaction (e.g. the dinner). Null, or no longer a member,
   * means the default: the member with the largest absolute amount.
   */
  anchorTransactionId: string | null
  source: TransactionGroupSource
  /** Relations behind the ids above; not loaded by default. */
  category?: Category | null
}

type Member = { id?: string; amount: number; date: Date }

/**
 * The group's main transaction: the chosen anchor if it's still a member,
 * otherwise the largest absolute amount (ties: earliest, then lowest id).
 */
export function effectiveAnchor<M extends Member>(
  anchorTransactionId: string | null,
  members: M[]
): M | null {
  const chosen = members.find((member) => member.id === anchorTransactionId)
  if (chosen) return chosen
  return (
    [...members].sort(
      (a, b) =>
        Math.abs(b.amount) - Math.abs(a.amount) ||
        a.date.getTime() - b.date.getTime() ||
        (a.id ?? '').localeCompare(b.id ?? '')
    )[0] ?? null
  )
}
