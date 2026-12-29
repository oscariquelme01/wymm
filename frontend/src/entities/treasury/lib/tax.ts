import type { BusinessExpense, EntryType, Rates, Tax, TreasuryEntry } from '../model/treasury.schema'

// The tax rules, as agreed: VAT is never the user's money; IRPF is tax on their income.

export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

/** Fixed for now; `GET /treasury` sends them. */
export const DEFAULT_RATES: Rates = { vat: 21, withheld: 15, irpf: 30 }

export type InvoiceBreakdown = {
  /** The invoice before VAT, plus what the client withheld: what was earned. */
  earned: number
  /** Collected for Hacienda: to the VAT reserve, never income or spending. */
  vat: number
  /** Already paid by the client. */
  irpfWithheld: number
  /** Still owed: to the IRPF reserve. */
  irpfSetAside: number
  irpf: number
  /** What's the user's: earned minus all its IRPF. */
  keep: number
}

/**
 * An invoice that landed as `received`. €3,180 → invoice €3,000; VAT €630; IRPF €450 withheld +
 * €450 set aside; keep €2,100. VAT and the IRPF to set aside can be typed over; withheld stays.
 */
export function invoiceBreakdown(received: number, rates: Rates = DEFAULT_RATES, overrides: { vat?: number; irpfSetAside?: number } = {}): InvoiceBreakdown {
  const base = received / (1 + rates.vat / 100 - rates.withheld / 100)
  const irpfWithheld = round2((base * rates.withheld) / 100)
  const vat = round2(overrides.vat ?? (base * rates.vat) / 100)
  const irpfSetAside = round2(overrides.irpfSetAside ?? Math.max(0, (base * (rates.irpf - rates.withheld)) / 100))
  return {
    earned: round2(received - vat + irpfWithheld),
    vat,
    irpfWithheld,
    irpfSetAside,
    irpf: round2(irpfWithheld + irpfSetAside),
    keep: round2(received - vat - irpfSetAside),
  }
}

/**
 * What a business expense takes off the reserves: the VAT inside it (Includes VAT) and the IRPF its
 * net saves (Deductible). Hetzner €42 with both → VAT €7.29, IRPF €10.41.
 */
export function businessRelief(amount: number, { includesVat, deductible }: BusinessExpense, rates: Rates = DEFAULT_RATES): { vat: number; irpf: number } {
  const paid = Math.abs(amount)
  const vatPart = includesVat ? (paid * rates.vat) / (100 + rates.vat) : 0
  return { vat: round2(vatPart), irpf: round2(deductible ? ((paid - vatPart) * rates.irpf) / 100 : 0) }
}

/** The reserves the entries add up to (IRPF withheld isn't in one: the client paid it). */
export function reservesOf(entries: readonly Pick<TreasuryEntry, 'tax' | 'type' | 'amount'>[]): Record<Tax, number> {
  const sum = (tax: Tax) => round2(entries.filter((entry) => entry.tax === tax && entry.type !== 'irpf_withheld').reduce((total, entry) => total + entry.amount, 0))
  return { vat: sum('vat'), irpf: sum('irpf') }
}

export const entryTypeLabels: Record<EntryType, string> = {
  vat_collected: 'VAT collected',
  irpf_withheld: 'IRPF withheld by the client',
  irpf_set_aside: 'Set aside for IRPF',
  vat_paid: 'VAT paid',
  irpf_paid: 'IRPF paid',
  vat_deductible: 'Deductible VAT',
  irpf_deduction: 'Deductible expense',
  adjustment: 'Adjustment',
}

export const taxLabels: Record<Tax, string> = { vat: 'VAT', irpf: 'IRPF' }
