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

/** A present (not missing, not deleted) row as read models load it. */
type UnitRow = { id: string; /** YYYY-MM-DD */ date: string; amount: number }

export type CollapsedUnit<R> =
  | { kind: 'transaction'; row: R }
  | {
      kind: 'group'
      id: string
      /** Its effective main transaction: gives the unit its date. */
      anchor: R
      /** Date ascending, then id. */
      members: R[]
      /** Sum of the members, to the cent. */
      amount: number
    }

/**
 * One unit per ungrouped row and one per group, from present rows only (the
 * same rule as analytics): a grouped row never stands on its own.
 */
export function collapseGroups<R extends UnitRow>(
  rows: R[],
  groupOf: (row: R) => { id: string; anchorTransactionId: string | null } | null
): CollapsedUnit<R>[] {
  const units: CollapsedUnit<R>[] = []
  const groups = new Map<string, { anchorId: string | null; rows: R[] }>()
  for (const row of rows) {
    const group = groupOf(row)
    if (!group) {
      units.push({ kind: 'transaction', row })
      continue
    }
    const entry = groups.get(group.id) ?? {
      anchorId: group.anchorTransactionId,
      rows: [],
    }
    entry.rows.push(row)
    groups.set(group.id, entry)
  }
  for (const [id, { anchorId, rows: members }] of groups) {
    const anchor = effectiveAnchor(
      anchorId,
      members.map((row) => ({
        id: row.id,
        amount: row.amount,
        date: new Date(`${row.date}T00:00:00Z`),
        row,
      }))
    )!.row
    units.push({
      kind: 'group',
      id,
      anchor,
      members: [...members].sort(
        (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
      ),
      amount:
        members.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) /
        100,
    })
  }
  return units
}
