import { z } from 'zod'

// Response of `GET /analytics/timeseries`. Amounts are euros: income and spending are positive,
// net = income − spending. Unreviewed rows count in neither.

export const timeseriesSchema = z.array(z.object({
  /** The bucket's first day, `YYYY-MM-DD`. */
  date: z.string(),
  income: z.number(),
  spending: z.number(),
  net: z.number(),
}))

export type TimeseriesPoint = z.infer<typeof timeseriesSchema>[number]
