import { CategoryTree } from 'src/categories/domain/category-tree'
import { effectiveAnchor } from 'src/transactions/domain/transaction-group.entity'

/**
 * The rules that turn transactions into income and spending (see the
 * "Grouping and categories" spec). Pure: everything here is unit-tested.
 *
 * A unit is either one ungrouped transaction or one whole group.
 * - Ungrouped: counts on its own date, in its own category, by the
 *   category's kind and with its sign. Money in under an expense category
 *   is negative spending (a refund or reimbursement), not income.
 * - Group: counts on its main transaction's date, in the group's category.
 *   Total < 0 is spending, > 0 is income, 0 is nothing.
 * - Excluded kinds (transfers, savings) count as neither.
 * - No category, an unknown one, or a non-EUR amount: unreviewed, never
 *   silently counted as income or spending.
 * - Rows the bank stopped returning (missing) are left out entirely.
 * - Tax entries change what a row counts as (see `countedOf`): an invoice
 *   counts what was earned and adds its IRPF to the Taxes category, a tax
 *   payment counts nothing, a business expense counts without its VAT and
 *   its IRPF relief reduces Taxes.
 */

export const REPORTING_CURRENCY = 'EUR'

export type AnalyticsRow = {
  id: string
  /** Signed. */
  amount: number
  currency: string
  /** YYYY-MM-DD, when it happened. */
  date: string
  /** The row's own category (ignored while it's in a group). */
  categoryId: string | null
  missing: boolean
  /** Totals of its tax entries, as positive amounts; null without entries. */
  tax: RowTax | null
  group: {
    id: string
    categoryId: string | null
    anchorTransactionId: string | null
  } | null
}

export type RowTax = {
  vatCollected: number
  irpfWithheld: number
  irpfSetAside: number
  vatDeductible: number
  irpfDeduction: number
  /** It paid Hacienda out of a reserve (vat_paid / irpf_paid). */
  taxPaid: boolean
}

export type Unit = {
  /** Transaction id, or group id; `<id>:taxes` for a unit's taxes. */
  id: string
  /** 'taxes': the IRPF a unit's invoices add to (or relief takes off) Taxes. */
  kind: 'transaction' | 'group' | 'taxes'
  /** YYYY-MM-DD the unit counts on. */
  date: string
  categoryId: string | null
  /** Signed sum, rounded to cents. */
  total: number
  currencies: string[]
  transactionIds: string[]
}

export type Classification =
  | { type: 'spending'; categoryId: string; amount: number }
  | { type: 'income'; categoryId: string; amount: number }
  | { type: 'excluded'; categoryId: string; amount: number }
  | { type: 'unreviewed'; amount: number }
  | { type: 'none' }

const toCents = (amount: number) => Math.round(amount * 100)
const fromCents = (cents: number) => cents / 100

/**
 * What a row counts as, given its tax entries: `amount` in its category,
 * plus `taxes` as spending in the Taxes category (negative: relief).
 * - Tax payment (out of a reserve): nothing; it was counted when earned.
 * - Invoice: earned (received − VAT + IRPF withheld); IRPF withheld + set
 *   aside go to Taxes.
 * - Business expense: its amount without the deductible VAT; its IRPF
 *   deduction takes off Taxes.
 * Without entries: just its amount.
 */
export function countedOf(row: Pick<AnalyticsRow, 'amount' | 'tax'>): {
  amount: number
  taxes: number
} {
  const tax = row.tax
  if (!tax) return { amount: row.amount, taxes: 0 }
  if (tax.taxPaid) return { amount: 0, taxes: 0 }
  return {
    amount:
      row.amount - tax.vatCollected + tax.irpfWithheld + tax.vatDeductible,
    taxes: tax.irpfWithheld + tax.irpfSetAside - tax.irpfDeduction,
  }
}

/**
 * Groups add up their members' counted amounts (and taxes). A unit with
 * taxes gets a companion 'taxes' unit in `taxesCategoryId`, on its date.
 */
export function buildUnits(
  rows: AnalyticsRow[],
  taxesCategoryId: string | null = null
): Unit[] {
  const units: Unit[] = []
  const groups = new Map<string, AnalyticsRow[]>()
  const withTaxes = (unit: Unit, taxesCents: number) => {
    units.push(unit)
    if (taxesCents === 0 || !taxesCategoryId) return
    units.push({
      ...unit,
      id: `${unit.id}:taxes`,
      kind: 'taxes',
      categoryId: taxesCategoryId,
      total: fromCents(-taxesCents), // spending: money out
    })
  }

  for (const row of rows) {
    if (row.missing) continue
    if (!row.group) {
      const counted = countedOf(row)
      withTaxes(
        {
          id: row.id,
          kind: 'transaction',
          date: row.date,
          categoryId: row.categoryId,
          total: fromCents(toCents(counted.amount)),
          currencies: [row.currency],
          transactionIds: [row.id],
        },
        toCents(counted.taxes)
      )
      continue
    }
    const members = groups.get(row.group.id) ?? []
    members.push(row)
    groups.set(row.group.id, members)
  }

  for (const [groupId, members] of groups) {
    const group = members[0].group!
    const anchor = effectiveAnchor(
      group.anchorTransactionId,
      members.map((member) => ({
        ...member,
        date: new Date(`${member.date}T00:00:00Z`),
      }))
    )!
    const counted = members.map(countedOf)
    withTaxes(
      {
        id: groupId,
        kind: 'group',
        date: anchor.date.toISOString().slice(0, 10),
        categoryId: group.categoryId,
        total: fromCents(
          counted.reduce((sum, member) => sum + toCents(member.amount), 0)
        ),
        currencies: [...new Set(members.map((member) => member.currency))],
        transactionIds: members.map((member) => member.id),
      },
      counted.reduce((sum, member) => sum + toCents(member.taxes), 0)
    )
  }
  return units
}

export function classify(unit: Unit, tree: CategoryTree): Classification {
  if (unit.currencies.some((currency) => currency !== REPORTING_CURRENCY)) {
    return { type: 'unreviewed', amount: unit.total }
  }
  const kind = unit.categoryId ? tree.kindOf(unit.categoryId) : null
  if (!unit.categoryId || !kind) {
    return { type: 'unreviewed', amount: unit.total }
  }
  const categoryId = unit.categoryId
  if (kind === 'excluded') {
    return { type: 'excluded', categoryId, amount: unit.total }
  }
  if (unit.kind === 'group') {
    if (unit.total < 0)
      return { type: 'spending', categoryId, amount: -unit.total }
    if (unit.total > 0)
      return { type: 'income', categoryId, amount: unit.total }
    return { type: 'none' }
  }
  return kind === 'expense'
    ? { type: 'spending', categoryId, amount: -unit.total }
    : { type: 'income', categoryId, amount: unit.total }
}

export type Totals = { income: number; spending: number }

export type CategoryTotals = {
  categoryId: string
  /** Counted directly in this category. */
  own: Totals
  /** This category plus all its subcategories. */
  total: Totals
}

export type Summary = {
  income: number
  spending: number
  /** income − spending */
  net: number
  excluded: { count: number; total: number }
  unreviewed: { count: number; total: number }
  byCategory: CategoryTotals[]
}

export type SummaryOptions = {
  /** Inclusive YYYY-MM-DD bounds on the date a unit counts on. */
  from?: string
  to?: string
  /** Only this category and its subcategories (unreviewed units drop out). */
  categoryId?: string
}

export function inRange(unit: Unit, options: SummaryOptions): boolean {
  return (
    (!options.from || unit.date >= options.from) &&
    (!options.to || unit.date <= options.to)
  )
}

function inCategory(
  classification: Classification,
  allowed: Set<string> | null
): boolean {
  if (!allowed) return true
  return (
    'categoryId' in classification && allowed.has(classification.categoryId)
  )
}

export function summarize(
  units: Unit[],
  tree: CategoryTree,
  categoryIds: string[],
  options: SummaryOptions = {}
): Summary {
  const allowed = options.categoryId
    ? new Set(tree.descendantsOf(options.categoryId))
    : null
  const own = new Map<string, { income: number; spending: number }>()
  const cents = {
    income: 0,
    spending: 0,
    excluded: 0,
    excludedCount: 0,
    unreviewed: 0,
    unreviewedCount: 0,
  }

  for (const unit of units) {
    if (!inRange(unit, options)) continue
    const result = classify(unit, tree)
    if (!inCategory(result, allowed)) continue
    switch (result.type) {
      case 'spending':
      case 'income': {
        const amount = toCents(result.amount)
        cents[result.type] += amount
        const bucket = own.get(result.categoryId) ?? { income: 0, spending: 0 }
        bucket[result.type] += amount
        own.set(result.categoryId, bucket)
        break
      }
      case 'excluded':
        cents.excluded += toCents(result.amount)
        cents.excludedCount++
        break
      case 'unreviewed':
        cents.unreviewed += toCents(result.amount)
        cents.unreviewedCount++
        break
    }
  }

  const byCategory = categoryIds.map((categoryId) => {
    const mine = own.get(categoryId) ?? { income: 0, spending: 0 }
    const withChildren = tree
      .descendantsOf(categoryId)
      .map((id) => own.get(id) ?? { income: 0, spending: 0 })
      .reduce(
        (sum, bucket) => ({
          income: sum.income + bucket.income,
          spending: sum.spending + bucket.spending,
        }),
        { income: 0, spending: 0 }
      )
    return {
      categoryId,
      own: {
        income: fromCents(mine.income),
        spending: fromCents(mine.spending),
      },
      total: {
        income: fromCents(withChildren.income),
        spending: fromCents(withChildren.spending),
      },
    }
  })

  return {
    income: fromCents(cents.income),
    spending: fromCents(cents.spending),
    net: fromCents(cents.income - cents.spending),
    excluded: { count: cents.excludedCount, total: fromCents(cents.excluded) },
    unreviewed: {
      count: cents.unreviewedCount,
      total: fromCents(cents.unreviewed),
    },
    byCategory,
  }
}

export type Interval = 'day' | 'week' | 'month' | 'year'
export const INTERVALS: Interval[] = ['day', 'week', 'month', 'year']

/** Start of the bucket a YYYY-MM-DD date falls in (weeks start on Monday). */
export function bucketOf(date: string, interval: Interval): string {
  if (interval === 'day') return date
  if (interval === 'month') return `${date.slice(0, 7)}-01`
  if (interval === 'year') return `${date.slice(0, 4)}-01-01`
  const day = new Date(`${date}T00:00:00Z`)
  const sinceMonday = (day.getUTCDay() + 6) % 7
  day.setUTCDate(day.getUTCDate() - sinceMonday)
  return day.toISOString().slice(0, 10)
}

export type TimeseriesPoint = {
  /** Bucket start, YYYY-MM-DD. */
  date: string
  income: number
  spending: number
  net: number
  unreviewedCount: number
}

export function timeseries(
  units: Unit[],
  tree: CategoryTree,
  interval: Interval,
  options: SummaryOptions = {}
): TimeseriesPoint[] {
  const buckets = new Map<string, Unit[]>()
  for (const unit of units) {
    if (!inRange(unit, options)) continue
    const key = bucketOf(unit.date, interval)
    buckets.set(key, [...(buckets.get(key) ?? []), unit])
  }
  return [...buckets.keys()].sort().map((date) => {
    const summary = summarize(buckets.get(date)!, tree, [], {
      categoryId: options.categoryId,
    })
    return {
      date,
      income: summary.income,
      spending: summary.spending,
      net: summary.net,
      unreviewedCount: summary.unreviewed.count,
    }
  })
}
