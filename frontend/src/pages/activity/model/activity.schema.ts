import { z } from 'zod'
import { accountRoleSchema } from '@entities/account'
import { taxDetailsSchema, type TaxDetails } from '@entities/treasury'

// `GET /activity?month=YYYY-MM`, and the edits: `PATCH /transactions/:id`, `PATCH /groups/:id`,
// `DELETE /groups/:id`. Amounts are euros, signed: money in is positive. Dates are `YYYY-MM-DD`.

const accountRefSchema = z.object({ id: z.string(), institution: z.string(), role: accountRoleSchema.nullable() })

const memberSchema = z.object({
  id: z.string(),
  date: z.string(),
  amount: z.number(),
  description: z.string(),
  name: z.string().nullable(),
  account: accountRefSchema,
})

export const activityItemSchema = z.object({
  /** The transaction's id, or the group's when `kind` is `group`. */
  id: z.string(),
  kind: z.enum(['transaction', 'group']),
  /** A group's: its main transaction's. */
  date: z.string(),
  /** A group's: its net. */
  amount: z.number(),
  /** The bank's text (a group's main transaction's). */
  description: z.string(),
  name: z.string().nullable(),
  /** `null`: not reviewed yet, so not counted. */
  categoryId: z.string().nullable(),
  account: accountRefSchema,
  /** A group's transactions; none for a transaction. */
  members: z.array(memberSchema),
  /** What it means for the Treasury reserves; `null` when nothing. */
  tax: taxDetailsSchema.nullable(),
})

export const activityListSchema = z.object({
  /** Newest first. */
  items: z.array(activityItemSchema),
})

export type ActivityItem = z.infer<typeof activityItemSchema>
export type ActivityMember = z.infer<typeof memberSchema>

export type TransactionPatch = { name?: string | null; categoryId?: string | null } & Partial<TaxDetails>
export type GroupPatch = { name?: string | null; categoryId?: string | null; removeTransactionIds?: string[] }
