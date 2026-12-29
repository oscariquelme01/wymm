import BaseModel from 'src/db/domain/base.entity'

export type Tax = 'vat' | 'irpf'
export const TAXES: Tax[] = ['vat', 'irpf']

export type TaxEntryType =
  /** An invoice's VAT: into the VAT reserve. */
  | 'vat_collected'
  /** IRPF the client already paid for the user (not in a reserve). */
  | 'irpf_withheld'
  /** The rest of an invoice's IRPF: into the IRPF reserve. */
  | 'irpf_set_aside'
  /** Paying Hacienda out of a reserve. */
  | 'vat_paid'
  | 'irpf_paid'
  /** A business expense's VAT and IRPF relief. */
  | 'vat_deductible'
  | 'irpf_deduction'
  /** Moving a reserve by hand. */
  | 'adjustment'
export const TAX_ENTRY_TYPES: TaxEntryType[] = [
  'vat_collected',
  'irpf_withheld',
  'irpf_set_aside',
  'vat_paid',
  'irpf_paid',
  'vat_deductible',
  'irpf_deduction',
  'adjustment',
]

/**
 * One movement of a tax reserve. A transaction's entries come from its tax
 * details and are always replaced as a set; adjustments have no transaction.
 */
export interface TaxEntry extends BaseModel {
  transactionId: string | null
  type: TaxEntryType
  tax: Tax
  /** Signed effect on that reserve: collected/set aside/withheld > 0; paid/relief < 0. */
  amount: number
  /** YYYY-MM-DD: the transaction's date, or the day of the adjustment. */
  date: string
  /** Adjustments only. */
  note: string | null
}
