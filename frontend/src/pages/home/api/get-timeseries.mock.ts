import { mockDelay } from '@shared/api'
import { timeseriesSchema, type TimeseriesPoint } from '../model/analytics.schema'
import { ledgerMock, ledgerMonthsBetween, type AnalyticsQuery } from '@entities/summary'
import type { TimeseriesInterval } from '../model/timeseries-interval'

const round = (value: number) => Math.round(value * 100) / 100

/** Mock of `getTimeseries`, for `npm run dev:mock`: buckets with data only, like the API. */
export async function getTimeseriesMock(query: AnalyticsQuery & { interval: TimeseriesInterval }): Promise<TimeseriesPoint[]> {
  await mockDelay()
  const months = ledgerMonthsBetween(ledgerMock(), query.startDate, query.endDate)

  const buckets = new Map<string, { income: number; spending: number }>()
  for (const month of months) {
    const date = query.interval === 'year' ? `${month.month.slice(0, 4)}-01-01` : `${month.month}-01`
    const bucket = buckets.get(date) ?? { income: 0, spending: 0 }
    bucket.income += month.income
    bucket.spending += month.spending
    buckets.set(date, bucket)
  }

  return timeseriesSchema.parse([...buckets].map(([date, { income, spending }]) => ({
    date,
    income: round(income),
    spending: round(spending),
    net: round(income - spending),
  })))
}
