import { Tax, TaxEntry, TaxEntryType } from './tax-entry.entity'

/**
 * The tax rules, as agreed (and as frontend/src/entities/treasury/lib/tax.ts
 * computes them): VAT is never the user's money; IRPF is tax on their
 * income. Pure, so every number here is unit-tested.
 */

/** Percentages: VAT, IRPF the client withholds, IRPF to plan for. Fixed for now. */
export const RATES = { vat: 21, withheld: 15, irpf: 30 } as const

export const round2 = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100

export type InvoiceTax = {
  vat: number
  irpfWithheld: number
  irpfSetAside: number
}
export type BusinessExpense = { includesVat: boolean; deductible: boolean }

/** What a transaction means for the reserves. Each part null when it doesn't apply. */
export type TaxDetails = {
  /** Money into Treasury: an invoice paid. */
  invoice: InvoiceTax | null
  /** Money out of Treasury: which reserve it paid. */
  taxPayment: Tax | null
  /** Money out anywhere: a business expense. */
  business: BusinessExpense | null
}

export const NO_TAX: TaxDetails = {
  invoice: null,
  taxPayment: null,
  business: null,
}

/**
 * An invoice that landed as `received`. €3,180 → base €3,000; VAT €630;
 * IRPF €450 withheld + €450 set aside. VAT and the IRPF to set aside may be
 * overridden; withheld is always computed.
 */
export function invoiceTax(
  received: number,
  overrides: { vat?: number; irpfSetAside?: number } = {}
): InvoiceTax {
  const base = received / (1 + RATES.vat / 100 - RATES.withheld / 100)
  return {
    vat: round2(overrides.vat ?? (base * RATES.vat) / 100),
    irpfWithheld: round2((base * RATES.withheld) / 100),
    irpfSetAside: round2(
      overrides.irpfSetAside ??
        Math.max(0, (base * (RATES.irpf - RATES.withheld)) / 100)
    ),
  }
}

/** A business expense's relief: €42 with both flags → VAT €7.29, IRPF €10.41. */
export function businessRelief(
  amount: number,
  { includesVat, deductible }: BusinessExpense
): { vat: number; irpf: number } {
  const paid = Math.abs(amount)
  const vatPart = includesVat ? (paid * RATES.vat) / (100 + RATES.vat) : 0
  return {
    vat: round2(vatPart),
    irpf: round2(deductible ? ((paid - vatPart) * RATES.irpf) / 100 : 0),
  }
}

type EntryDraft = Pick<TaxEntry, 'type' | 'tax' | 'amount'>

/** The entries a transaction of `amount` gets for its details (zero entries left out). */
export function entriesFor(amount: number, details: TaxDetails): EntryDraft[] {
  const drafts: EntryDraft[] = []
  const add = (type: TaxEntryType, tax: Tax, value: number) => {
    if (round2(value) !== 0) drafts.push({ type, tax, amount: round2(value) })
  }
  if (details.invoice) {
    add('vat_collected', 'vat', details.invoice.vat)
    add('irpf_withheld', 'irpf', details.invoice.irpfWithheld)
    add('irpf_set_aside', 'irpf', details.invoice.irpfSetAside)
  }
  if (details.taxPayment) {
    add(`${details.taxPayment}_paid`, details.taxPayment, -Math.abs(amount))
  }
  if (details.business) {
    const relief = businessRelief(amount, details.business)
    add('vat_deductible', 'vat', -relief.vat)
    add('irpf_deduction', 'irpf', -relief.irpf)
  }
  return drafts
}

/** Back from a transaction's entries to its details; null without entries. */
export function detailsFrom(
  entries: Array<Pick<TaxEntry, 'type' | 'amount'>>
): TaxDetails | null {
  if (!entries.length) return null
  const sum = (type: TaxEntryType) =>
    round2(
      entries
        .filter((entry) => entry.type === type)
        .reduce((total, entry) => total + entry.amount, 0)
    )
  const has = (type: TaxEntryType) => entries.some((e) => e.type === type)
  return {
    invoice:
      has('vat_collected') || has('irpf_withheld') || has('irpf_set_aside')
        ? {
            vat: sum('vat_collected'),
            irpfWithheld: sum('irpf_withheld'),
            irpfSetAside: sum('irpf_set_aside'),
          }
        : null,
    taxPayment: has('vat_paid') ? 'vat' : has('irpf_paid') ? 'irpf' : null,
    business:
      has('vat_deductible') || has('irpf_deduction')
        ? {
            includesVat: has('vat_deductible'),
            deductible: has('irpf_deduction'),
          }
        : null,
  }
}

/**
 * The details after `input` replaces the parts it carries (null clears
 * one). The invoice's withheld IRPF is always computed from the amount.
 */
export function mergeTaxDetails(
  amount: number,
  current: TaxDetails | null,
  input: TaxDetailsInput
): TaxDetails {
  const base = current ?? NO_TAX
  const invoice = input.invoice === undefined ? base.invoice : input.invoice
  return {
    invoice: invoice ? invoiceTax(amount, invoice) : null,
    taxPayment:
      input.taxPayment === undefined ? base.taxPayment : input.taxPayment,
    business: input.business === undefined ? base.business : input.business,
  }
}

/** Where each part may go; an error message, or null when it's fine. */
export function checkTaxDetails(
  details: TaxDetails,
  transaction: { amount: number; onTreasury: boolean }
): string | null {
  if (details.invoice && !(transaction.amount > 0 && transaction.onTreasury)) {
    return 'An invoice must be money into the Treasury account'
  }
  if (
    details.taxPayment &&
    !(transaction.amount < 0 && transaction.onTreasury)
  ) {
    return 'A tax payment must be money out of the Treasury account'
  }
  if (details.business && !(transaction.amount < 0)) {
    return 'A business expense must be money out'
  }
  if (details.business && details.taxPayment) {
    return 'A tax payment is not a business expense'
  }
  return null
}

/** Money set aside in the reserves. IRPF withheld isn't: the client paid it. */
export function reservesOf(
  entries: Array<Pick<TaxEntry, 'tax' | 'type' | 'amount'>>
): Record<Tax, number> {
  const sum = (tax: Tax) =>
    round2(
      entries
        .filter((entry) => entry.tax === tax && entry.type !== 'irpf_withheld')
        .reduce((total, entry) => total + entry.amount, 0)
    )
  return { vat: sum('vat'), irpf: sum('irpf') }
}

/** The Treasury balance minus both reserves. */
export function availableOf(
  balance: number,
  reserves: Record<Tax, number>
): number {
  return round2(balance - reserves.vat - reserves.irpf)
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/** What a client sends: the invoice's VAT and IRPF to set aside (withheld is computed). */
export type TaxDetailsInput = {
  invoice?: { vat: number; irpfSetAside: number } | null
  taxPayment?: Tax | null
  business?: BusinessExpense | null
}

/**
 * Validates the tax parts of a request body (catch-up resolve, PATCH
 * /transactions). Absent parts stay absent (undefined).
 */
export function parseTaxDetailsInput(
  body: Record<string, unknown>
): { error: string } | { details: TaxDetailsInput } {
  const details: TaxDetailsInput = {}
  const { invoice, taxPayment, business } = body
  if (invoice !== undefined) {
    if (invoice === null) details.invoice = null
    else if (
      isObject(invoice) &&
      isAmount(invoice.vat) &&
      isAmount(invoice.irpfSetAside) &&
      (invoice.irpfWithheld === undefined || isAmount(invoice.irpfWithheld))
    ) {
      // irpfWithheld is recomputed from the amount: the client's is ignored.
      details.invoice = { vat: invoice.vat, irpfSetAside: invoice.irpfSetAside }
    } else {
      return {
        error:
          'invoice must be { vat, irpfWithheld, irpfSetAside } (amounts ≥ 0) or null',
      }
    }
  }
  if (taxPayment !== undefined) {
    if (taxPayment !== null && taxPayment !== 'vat' && taxPayment !== 'irpf') {
      return { error: "taxPayment must be 'vat', 'irpf' or null" }
    }
    details.taxPayment = taxPayment
  }
  if (business !== undefined) {
    if (business === null) details.business = null
    else if (
      isObject(business) &&
      typeof business.includesVat === 'boolean' &&
      typeof business.deductible === 'boolean'
    ) {
      details.business = {
        includesVat: business.includesVat,
        deductible: business.deductible,
      }
    } else {
      return { error: 'business must be { includesVat, deductible } or null' }
    }
  }
  return { details }
}
