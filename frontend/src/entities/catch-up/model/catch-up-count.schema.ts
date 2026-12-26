import { z } from 'zod'

// Response of `GET /catch-up/count`.
export const catchUpCountSchema = z.object({
  /** Items waiting for review: everything that isn't counted until it is. */
  count: z.number().int().nonnegative(),
})

export type CatchUpCount = z.infer<typeof catchUpCountSchema>
