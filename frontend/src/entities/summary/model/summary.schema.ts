import { z } from 'zod'

// Response of `GET /analytics/summary`. Amounts are euros: income and spending are positive, net
// = income − spending. Unreviewed rows count in neither.

const flowsSchema = z.object({ income: z.number(), spending: z.number() })

export const summarySchema = z.object({
  income: z.number(),
  spending: z.number(),
  net: z.number(),
  unreviewed: z.object({ count: z.number().int(), total: z.number() }),
  /** Every category; `total` includes its subcategories, `own` doesn't. */
  byCategory: z.array(z.object({ categoryId: z.string(), own: flowsSchema, total: flowsSchema })),
})

export type Summary = z.infer<typeof summarySchema>
