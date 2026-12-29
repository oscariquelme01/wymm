import { z } from 'zod'
import { businessSchema, invoiceTaxSchema, taxSchema } from '@entities/treasury'

// `GET /catch-up`, `GET /catch-up/:id/payback-candidates`, `POST /catch-up/:id/resolve` and `/undo`.
// Amounts are euros, signed: money in is positive. Dates are `YYYY-MM-DD`.

export const accountRoleSchema = z.enum(['treasury', 'needs', 'wants'])

export const paybackCandidateSchema = z.object({
  transactionId: z.string(),
  /** Its group, when it already has paybacks. */
  groupId: z.string().nullable(),
  name: z.string(),
  date: z.string(),
  /** Negative: the expense, or its group's net. */
  amount: z.number(),
  /** Inflows already linked to it. */
  paybacks: z.number().int().nonnegative(),
})

export const confidenceSchema = z.enum(['low', 'medium', 'high'])

/** The LLM's read of the description. `categoryId: null`: it couldn't tell. */
export const proposalSchema = z.object({
  /** A short display name: "Mercadona", "Bizum from Alejandro". */
  name: z.string().nullable(),
  categoryId: z.string().nullable(),
  confidence: confidenceSchema,
  /** One line on why: "Spanish supermarket chain". */
  reasoning: z.string(),
})

const memberSchema = z.object({
  id: z.string(),
  date: z.string(),
  amount: z.number(),
  description: z.string(),
  name: z.string().nullable(),
})

export const catchUpItemSchema = z.object({
  /** The transaction's id, or the group's when `kind` is `group`. */
  id: z.string(),
  kind: z.enum(['transaction', 'group']),
  /** For a group, its main transaction's. */
  date: z.string(),
  /** For a group, its total. */
  amount: z.number(),
  /** The bank's text. */
  description: z.string(),
  /** The name the user gave it, if any. */
  name: z.string().nullable(),
  account: z.object({ id: z.string(), institution: z.string(), role: accountRoleSchema.nullable() }),
  /** A group's transactions; none for a transaction. */
  members: z.array(memberSchema),
  /** `null`: not analysed yet. */
  proposal: proposalSchema.nullable(),
})

export const catchUpListSchema = z.object({
  /** Oldest first. */
  items: z.array(catchUpItemSchema),
})

/** Newest first, filtered by `q`. */
export const paybackCandidateListSchema = z.array(paybackCandidateSchema)

/** Exactly one of `categoryId` and `paybackOf`. The tax parts are `null` when they don't apply. */
export const resolveBodySchema = z.object({
  name: z.string().nullable(),
  categoryId: z.string().nullable(),
  /** The expense this inflow pays back: groups them, and the group takes the expense's category. */
  paybackOf: z.string().nullable(),
  /** Money into Treasury: the invoice's VAT and IRPF. */
  invoice: invoiceTaxSchema.nullable(),
  /** Money out of Treasury: the reserve it paid. */
  taxPayment: taxSchema.nullable(),
  /** Other money out: a business expense. */
  business: businessSchema.nullable(),
})

export const queueLeftSchema = z.object({
  /** Items still waiting, after this change. */
  left: z.number().int().nonnegative(),
})

export type PaybackCandidate = z.infer<typeof paybackCandidateSchema>
export type Proposal = z.infer<typeof proposalSchema>
export type CatchUpItem = z.infer<typeof catchUpItemSchema>
export type ResolveBody = z.infer<typeof resolveBodySchema>
export type QueueLeft = z.infer<typeof queueLeftSchema>
