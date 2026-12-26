import { mockDelay } from '@shared/api'
import { summarySchema, type Summary } from '../model/analytics.schema'
import type { AnalyticsQuery } from './analytics-query'
import { ledgerMock, ledgerMonthsBetween } from './analytics-ledger.mock'
import { categoriesMock } from './list-categories.mock'

const round = (value: number) => Math.round(value * 100) / 100

/** Mock of `getSummary`, for `npm run dev:mock`. Roots carry the totals; children have none. */
export async function getSummaryMock(query: AnalyticsQuery): Promise<Summary> {
  await mockDelay()
  const ledger = ledgerMock()
  const months = ledgerMonthsBetween(ledger, query.startDate, query.endDate)
  const income = round(months.reduce((sum, month) => sum + month.income, 0))
  const spending = round(months.reduce((sum, month) => sum + month.spending, 0))
  const includesThisMonth = months.includes(ledger[ledger.length - 1]!)

  const byCategory = categoriesMock.map((category) => {
    const rootSpending = category.systemKey ? round(months.reduce((sum, month) => sum + (month.byRoot[category.systemKey!] ?? 0), 0)) : 0
    const rootIncome = category.systemKey === 'income' ? income : 0
    const flows = { income: rootIncome, spending: rootSpending }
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
