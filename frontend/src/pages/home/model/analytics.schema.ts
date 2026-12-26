import { z } from 'zod'

// Responses of `GET /analytics/summary` and `GET /analytics/timeseries`. Amounts are euros:
// income and spending are positive, net = income − spending. Unreviewed rows count in neither.

const flowsSchema = z.object({ income: z.number(), spending: z.number() })

export const summarySchema = z.object({
  income: z.number(),
  spending: z.number(),
  net: z.number(),
  unreviewed: z.object({ count: z.number().int(), total: z.number() }),
  /** Every category; `total` includes its subcategories, `own` doesn't. */
  byCategory: z.array(z.object({ categoryId: z.string(), own: flowsSchema, total: flowsSchema })),
})

export const timeseriesSchema = z.array(z.object({
  /** The bucket's first day, `YYYY-MM-DD`. */
  date: z.string(),
  income: z.number(),
  spending: z.number(),
  net: z.number(),
}))

export type Summary = z.infer<typeof summarySchema>
export type TimeseriesPoint = z.infer<typeof timeseriesSchema>[number]
