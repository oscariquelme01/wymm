import { CategoryTree } from 'src/categories/domain/category-tree'
import { classify, Unit } from 'src/analytics/domain/units'
import {
  TaxEntry,
  TaxEntryType,
} from 'src/transactions/domain/tax-entry.entity'

/**
 * The Treasury screen's "this year": what invoices earned, the taxes on it
 * and Autónomo, from the year's tax entries and analytics units. Pure.
 * Amounts are positive magnitudes, in euros.
 */

export type TreasuryMonth = {
  /** YYYY-MM */
  month: string
  earned: number
  /** Withheld + set aside − deductions. */
  irpf: number
  autonomo: number
}

export type TreasuryYear = {
  earned: number
  irpfWithheld: number
  irpfSetAside: number
  irpfDeductions: number
  /** Taxes-category spending without tax entries (Autónomo, other plain tax payments). */
  autonomo: number
  vatCollected: number
  vatPaid: number
  vatDeductible: number
  /** From January to `months`' last month. */
  months: TreasuryMonth[]
}

export type YearEntry = Pick<TaxEntry, 'type' | 'date' | 'amount'> & {
  transactionId: string | null
  /** The transaction's signed amount; null for adjustments. */
  transactionAmount: number | null
}

const INVOICE_TYPES: TaxEntryType[] = [
  'vat_collected',
  'irpf_withheld',
  'irpf_set_aside',
]

const toCents = (amount: number) => Math.round(amount * 100)

/** 'YYYY-01' … `lastMonth` (YYYY-MM). */
export function monthsUpTo(lastMonth: string): string[] {
  const [year, month] = lastMonth.split('-').map(Number)
  return Array.from(
    { length: month },
    (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`
  )
}

export function treasuryYear(input: {
  /** Entries dated in the year (up to `lastMonth`). */
  entries: YearEntry[]
  /** Analytics units of the same range. */
  units: Unit[]
  tree: CategoryTree
  taxesCategoryId: string | null
  /** YYYY-MM: the current month. */
  lastMonth: string
}): TreasuryYear {
  const months = new Map(
    monthsUpTo(input.lastMonth).map((month) => [
      month,
      { earned: 0, irpf: 0, autonomo: 0 },
    ])
  )
  const addTo = (
    date: string,
    key: 'earned' | 'irpf' | 'autonomo',
    cents: number
  ) => {
    const month = months.get(date.slice(0, 7))
    if (month) month[key] += cents
  }
  const byType = new Map<TaxEntryType, number>()
  const invoices = new Map<string, { date: string; cents: number }>()

  for (const entry of input.entries) {
    const cents = toCents(entry.amount)
    byType.set(entry.type, (byType.get(entry.type) ?? 0) + cents)
    // IRPF on income: withheld + set aside − deductions (stored negative).
    if (
      entry.type === 'irpf_withheld' ||
      entry.type === 'irpf_set_aside' ||
      entry.type === 'irpf_deduction'
    ) {
      addTo(entry.date, 'irpf', cents)
    }
    // Earned = received − VAT + withheld, once per invoice.
    if (INVOICE_TYPES.includes(entry.type) && entry.transactionId) {
      const invoice = invoices.get(entry.transactionId) ?? {
        date: entry.date,
        cents: toCents(entry.transactionAmount ?? 0),
      }
      if (entry.type === 'vat_collected') invoice.cents -= cents
      if (entry.type === 'irpf_withheld') invoice.cents += cents
      invoices.set(entry.transactionId, invoice)
    }
  }
  for (const invoice of invoices.values()) {
    addTo(invoice.date, 'earned', invoice.cents)
  }

  const taxes = input.taxesCategoryId
    ? new Set(input.tree.descendantsOf(input.taxesCategoryId))
    : new Set<string>()
  for (const unit of input.units) {
    if (unit.kind === 'taxes') continue // invoices' IRPF: counted above
    const counted = classify(unit, input.tree)
    if (counted.type === 'spending' && taxes.has(counted.categoryId)) {
      addTo(unit.date, 'autonomo', toCents(counted.amount))
    }
  }

  const total = (type: TaxEntryType) => (byType.get(type) ?? 0) / 100
  /** Relief and payments are stored negative. */
  const magnitude = (type: TaxEntryType) => -total(type) || 0
  const list = [...months].map(([month, cents]) => ({
    month,
    earned: cents.earned / 100,
    irpf: cents.irpf / 100,
    autonomo: cents.autonomo / 100,
  }))
  return {
    earned: list.reduce((sum, m) => sum + toCents(m.earned), 0) / 100,
    irpfWithheld: total('irpf_withheld'),
    irpfSetAside: total('irpf_set_aside'),
    irpfDeductions: magnitude('irpf_deduction'),
    autonomo: list.reduce((sum, m) => sum + toCents(m.autonomo), 0) / 100,
    vatCollected: total('vat_collected'),
    vatPaid: magnitude('vat_paid'),
    vatDeductible: magnitude('vat_deductible'),
    months: list,
  }
}
