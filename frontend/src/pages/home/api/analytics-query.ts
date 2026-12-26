/** Dates are inclusive `YYYY-MM-DD`. */
export type AnalyticsQuery = {
  startDate?: string
  endDate?: string
}

export type TimeseriesInterval = 'month' | 'year'
