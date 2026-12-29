import { z } from 'zod'

// `GET /treasury`, `GET /treasury/entries`, `POST /treasury/adjustments`, and the tax details a
// transaction carries (catch-up resolve, `PATCH /transactions/:id`, Activity items).

export const taxSchema = z.enum(['vat', 'irpf'])

export const ratesSchema = z.object({ vat: z.number(), withheld: z.number(), irpf: z.number() })

/** One month of the year: what invoices earned, the IRPF on it (withheld + set aside − deductions), Autónomo. */
export const treasuryMonthSchema = z.object({
  /** `YYYY-MM`. */
  month: z.string(),
  earned: z.number(),
  irpf: z.number(),
  autonomo: z.number(),
})

export const treasurySchema = z.object({
  /** `null` until an account has the Treasury role. */
  accountId: z.string().nullable(),
  institution: z.string().nullable(),
  balance: z.number().nullable(),
  /** Money in the balance that isn't the user's: VAT owed, and IRPF planned for. */
  reserves: z.object({ vat: z.number(), irpf: z.number() }),
  /** Balance minus both reserves. */
  available: z.number().nullable(),
  /** Percentages: VAT, IRPF the client withholds, IRPF to plan for. */
  rates: ratesSchema,
  /** This calendar year so far. */
  year: z.object({
    earned: z.number(),
    irpfWithheld: z.number(),
    irpfSetAside: z.number(),
    irpfDeductions: z.number(),
    autonomo: z.number(),
    vatCollected: z.number(),
    vatPaid: z.number(),
    vatDeductible: z.number(),
    /** January to the current month. */
    months: z.array(treasuryMonthSchema),
  }),
})

export const entryTypeSchema = z.enum([
  'vat_collected', 'irpf_withheld', 'irpf_set_aside', 'vat_paid', 'irpf_paid', 'vat_deductible', 'irpf_deduction', 'adjustment',
])

export const entrySchema = z.object({
  id: z.string(),
  date: z.string(),
  type: entryTypeSchema,
  tax: taxSchema,
  /** Its effect on that reserve (signed). */
  amount: z.number(),
  transactionId: z.string().nullable(),
  /** The transaction's name (or bank text), or the adjustment's note. */
  label: z.string(),
})

export const entriesPageSchema = z.object({
  /** Newest first. */
  items: z.array(entrySchema),
  hasMore: z.boolean(),
})

export const invoiceTaxSchema = z.object({ vat: z.number(), irpfWithheld: z.number(), irpfSetAside: z.number() })
export const businessSchema = z.object({ includesVat: z.boolean(), deductible: z.boolean() })

/** What a transaction means for the reserves. Each part `null` when it doesn't apply. */
export const taxDetailsSchema = z.object({
  /** Money into Treasury: an invoice paid. */
  invoice: invoiceTaxSchema.nullable(),
  /** Money out of Treasury: which reserve it paid. */
  taxPayment: taxSchema.nullable(),
  /** Money out anywhere: a business expense. */
  business: businessSchema.nullable(),
})

export type Tax = z.infer<typeof taxSchema>
export type Rates = z.infer<typeof ratesSchema>
export type Treasury = z.infer<typeof treasurySchema>
export type TreasuryMonth = z.infer<typeof treasuryMonthSchema>
export type TreasuryEntry = z.infer<typeof entrySchema>
export type EntryType = z.infer<typeof entryTypeSchema>
export type EntriesPage = z.infer<typeof entriesPageSchema>
export type InvoiceTax = z.infer<typeof invoiceTaxSchema>
export type BusinessExpense = z.infer<typeof businessSchema>
export type TaxDetails = z.infer<typeof taxDetailsSchema>
