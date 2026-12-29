import { z } from 'zod'

// `GET /banking/list-banks` and `POST /auth/connect-account`.

export const bankSchema = z.object({
  /** Shown, and sent as the `institutionId` to connect. */
  name: z.string(),
  country: z.string(),
  accountTypes: z.array(z.string()),
  /** Seconds. */
  maximumConsentValidity: z.number(),
})

export const bankListSchema = z.array(bankSchema)

/** `POST /auth/connect-account`: the bank's consent page to send the browser to. */
export const consentUrlSchema = z.object({ url: z.string().min(1) })

export type Bank = z.infer<typeof bankSchema>
