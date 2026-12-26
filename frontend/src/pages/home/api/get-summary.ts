import { fetchValidatedJson, toQuery } from '@shared/api'
import { summarySchema, type Summary } from '../model/analytics.schema'
import type { AnalyticsQuery } from './analytics-query'
import { getSummaryMock } from './get-summary.mock'

export function getSummary(query: AnalyticsQuery): Promise<Summary> {
  if (import.meta.env.MODE === 'mock') return getSummaryMock(query)
  return fetchValidatedJson(`/analytics/summary${toQuery(query)}`, summarySchema)
}
