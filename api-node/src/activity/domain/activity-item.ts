import { AccountRole } from 'src/accounts/domain/account.entity'
import { collapseGroups } from 'src/transactions/domain/transaction-group.entity'
import { TaxDetails } from 'src/transactions/domain/tax'

/**
 * The Activity list: every present transaction, a group as one item. Pure,
 * so it's unit-tested. Amounts are signed euros (money in > 0); dates are
 * YYYY-MM-DD.
 */

export type ActivityAccount = {
  id: string
  institution: string
  role: AccountRole | null
}

export type ActivityMember = {
  id: string
  date: string
  amount: number
  description: string
  name: string | null
  account: ActivityAccount
}

export type ActivityItem = {
  /** Transaction id, or group id when kind = 'group'. */
  id: string
  kind: 'transaction' | 'group'
  /** A group's is its main transaction's date (same rule as analytics). */
  date: string
  /** A group's is the sum of its present members. */
  amount: number
  /** The bank's text (a group's main transaction's). */
  description: string
  /** transactions.name, or the group's name. */
  name: string | null
  /** Its own category, or the group's. Null = unreviewed. */
  categoryId: string | null
  /** A group's main transaction's account. */
  account: ActivityAccount
  /** Present members, date ascending; [] for transactions. */
  members: ActivityMember[]
  /** A transaction's tax details; null without tax entries, and for groups. */
  tax: TaxDetails | null
}

/** One present transaction, as the read model loads it. */
export type ActivityRow = ActivityMember & {
  /** Its own categorization (ignored while grouped). */
  categoryId: string | null
  tax: TaxDetails | null
  group: {
    id: string
    name: string | null
    categoryId: string | null
    anchorTransactionId: string | null
  } | null
}

export type ActivityFilters = {
  /** Inclusive bounds on the item's date. */
  from?: string
  to?: string
  /** 'in': amount > 0, 'out': amount < 0 (a group's net amount). */
  type?: 'in' | 'out'
  /** Bounds on |amount|. */
  minAmount?: number
  maxAmount?: number
  /** Only items without a category. */
  unreviewed?: boolean
}

/** Newest first (date, then id, both descending). */
export function buildActivityItems(rows: ActivityRow[]): ActivityItem[] {
  return collapseGroups(rows, (row) => row.group)
    .map((unit): ActivityItem => {
      if (unit.kind === 'transaction') {
        const { row } = unit
        return {
          id: row.id,
          kind: 'transaction',
          date: row.date,
          amount: row.amount,
          description: row.description,
          name: row.name,
          categoryId: row.categoryId,
          account: row.account,
          members: [],
          tax: row.tax,
        }
      }
      const { anchor } = unit
      return {
        id: unit.id,
        kind: 'group',
        date: anchor.date,
        amount: unit.amount,
        description: anchor.description,
        name: anchor.group!.name,
        categoryId: anchor.group!.categoryId,
        account: anchor.account,
        members: unit.members.map(
          ({ id, date, amount, description, name, account }) => ({
            id,
            date,
            amount,
            description,
            name,
            account,
          })
        ),
        tax: null,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
}

export function matchesFilters(
  item: ActivityItem,
  filters: ActivityFilters
): boolean {
  const size = Math.abs(item.amount)
  return (
    (filters.from === undefined || item.date >= filters.from) &&
    (filters.to === undefined || item.date <= filters.to) &&
    (filters.type !== 'in' || item.amount > 0) &&
    (filters.type !== 'out' || item.amount < 0) &&
    (filters.minAmount === undefined || size >= filters.minAmount) &&
    (filters.maxAmount === undefined || size <= filters.maxAmount) &&
    (!filters.unreviewed || item.categoryId === null)
  )
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const AMOUNT = /^\d+(\.\d+)?$/

/** Validates GET /activity's query. Empty values count as absent. */
export function parseActivityFilters(
  query: Record<string, unknown>
): { error: string } | { filters: ActivityFilters } {
  const filters: ActivityFilters = {}
  const value = (key: string): string | undefined => {
    const raw = query[key]
    if (raw === undefined || raw === '') return undefined
    if (typeof raw !== 'string') throw new Error(`${key} must be given once`)
    return raw
  }
  try {
    for (const key of ['from', 'to'] as const) {
      const date = value(key)
      if (date === undefined) continue
      if (
        !DATE.test(date) ||
        new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
      ) {
        throw new Error(`${key} must be a date like 2026-11-07`)
      }
      filters[key] = date
    }
    const type = value('type')
    if (type !== undefined) {
      if (type !== 'in' && type !== 'out') {
        throw new Error("type must be 'in' or 'out'")
      }
      filters.type = type
    }
    for (const key of ['minAmount', 'maxAmount'] as const) {
      const amount = value(key)
      if (amount === undefined) continue
      if (!AMOUNT.test(amount)) {
        throw new Error(`${key} must be a number ≥ 0, like 12.5`)
      }
      filters[key] = Number(amount)
    }
    const unreviewed = value('unreviewed')
    if (unreviewed !== undefined) {
      if (unreviewed !== 'true' && unreviewed !== 'false') {
        throw new Error("unreviewed must be 'true' or 'false'")
      }
      filters.unreviewed = unreviewed === 'true'
    }
  } catch (e) {
    return { error: (e as Error).message }
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    return { error: 'from must not be after to' }
  }
  if (
    filters.minAmount !== undefined &&
    filters.maxAmount !== undefined &&
    filters.minAmount > filters.maxAmount
  ) {
    return { error: 'minAmount must not be greater than maxAmount' }
  }
  return { filters }
}
