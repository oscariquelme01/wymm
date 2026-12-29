import { fetchValidatedJson, toQuery } from '@shared/api'
import { timeseriesSchema, type TimeseriesPoint } from '../model/analytics.schema'
import type { AnalyticsQuery } from '@entities/summary'
import type { TimeseriesInterval } from '../model/timeseries-interval'
import { getTimeseriesMock } from './get-timeseries.mock'

/** One point per bucket that has data, oldest first. */
export function getTimeseries(query: AnalyticsQuery & { interval: TimeseriesInterval }): Promise<TimeseriesPoint[]> {
  if (import.meta.env.MODE === 'mock') return getTimeseriesMock(query)
  return fetchValidatedJson(`/analytics/timeseries${toQuery(query)}`, timeseriesSchema)
}
