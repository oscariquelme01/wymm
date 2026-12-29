import { categoriesMock } from '@entities/category/@x/summary'
import { mockDelay } from '@shared/api'
import { summarySchema, type Summary } from '../model/summary.schema'
import type { AnalyticsQuery } from './analytics-query'
import { ledgerMock, ledgerMonthsBetween } from './analytics-ledger.mock'

const round = (value: number) => Math.round(value * 100) / 100

// Of a root's money, what the design's subcategories had (Vehicle Expenses was all of
// Transportation); any other subcategory, including new ones, gets nothing yet.
const childShares: Record<string, number> = {
  'cat-groceries': 0.4,
  'cat-restaurants': 0.25,
  'cat-vehicle': 1,
  'cat-freelance': 0.2,
}

/**
 * Mock of `getSummary`, for `npm run dev:mock`. The ledger has totals per root; the design's
 * subcategories take a share of their root's (`total` includes them, `own` doesn't).
 */
export async function getSummaryMock(query: AnalyticsQuery): Promise<Summary> {
  await mockDelay()
  const ledger = ledgerMock()
  const months = ledgerMonthsBetween(ledger, query.startDate, query.endDate)
  const income = round(months.reduce((sum, month) => sum + month.income, 0))
  const spending = round(months.reduce((sum, month) => sum + month.spending, 0))
  const includesThisMonth = months.includes(ledger[ledger.length - 1]!)
  const categories = categoriesMock()

  const rootTotal = (systemKey: string | null) => ({
    income: systemKey === 'income' ? income : 0,
    spending: systemKey ? round(months.reduce((sum, month) => sum + (month.byRoot[systemKey] ?? 0), 0)) : 0,
  })
  const share = (flows: { income: number; spending: number }, part: number) =>
    ({ income: round(flows.income * part), spending: round(flows.spending * part) })

  const byCategory = categories.map((category) => {
    if (category.parentId === null) {
      const total = rootTotal(category.systemKey)
      const children = categories.filter((child) => child.parentId === category.id)
      const given = children.reduce((sum, child) => sum + (childShares[child.id] ?? 0), 0)
      return { categoryId: category.id, own: share(total, 1 - given), total }
    }
    const parent = categories.find((entry) => entry.id === category.parentId)
    const flows = share(rootTotal(parent?.systemKey ?? null), childShares[category.id] ?? 0)
    return { categoryId: category.id, own: flows, total: flows }
  })

  return summarySchema.parse({
    income,
    spending,
    net: round(income - spending),
    unreviewed: includesThisMonth ? { count: 10, total: -812.4 } : { count: 0, total: 0 },
    byCategory,
  })
}
