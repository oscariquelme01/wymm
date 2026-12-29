import { z } from 'zod'

// Response of `GET /accounts`.

/** What the account is for. `null`: just connected, not chosen yet. */
export const accountRoleSchema = z.enum(['treasury', 'needs', 'wants'])

export const accountSchema = z.object({
  id: z.string(),
  /** The bank's name for the account. */
  name: z.string(),
  /** The bank: `Sabadell`. */
  institution: z.string(),
  /** Without spaces, as the bank sends it; `null` when it doesn't. */
  iban: z.string().nullable(),
  role: accountRoleSchema.nullable(),
  /** The bank's latest booked balance, in euros. */
  balance: z.number(),
  currency: z.string(),
  /** Treasury only: the balance minus the VAT and IRPF reserves. `null` on other accounts. */
  available: z.number().nullable(),
})

export const accountListSchema = z.array(accountSchema)

export type AccountRole = z.infer<typeof accountRoleSchema>
export type Account = z.infer<typeof accountSchema>
