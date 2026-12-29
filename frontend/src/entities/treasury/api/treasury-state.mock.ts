// The tax entries behind every treasury mock (`npm run dev:mock`), in memory: Catch up and
// Activity write them, the Treasury screen and Home's "available" read them. A believable year:
// invoices with their VAT and IRPF, a quarter's VAT and IRPF paid, Autónomo every month, two
// business expenses and an adjustment. Ids shared with Activity's mock link its items here.

import { mockAccounts } from '@entities/account/@x/treasury'
import { HttpError } from '@shared/api'
import { businessRelief, DEFAULT_RATES, invoiceBreakdown, reservesOf, round2 } from '../lib/tax'
import type { EntriesPage, Tax, TaxDetails, Treasury, TreasuryEntry, TreasuryMonth } from '../model/treasury.schema'

const pad = (value: number) => String(value).padStart(2, '0')
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const ago = (months: number, day: number, today = new Date()) => iso(new Date(today.getFullYear(), today.getMonth() - months, day))

// As in Activity's mock: before the 22nd, the design's days move back so nothing is in the future.
function designDate(day: number, monthOffset = 0, today = new Date()): string {
  const shift = today.getDate() >= 22 ? 0 : today.getDate() - 22
  return iso(new Date(today.getFullYear(), today.getMonth() + monthOffset, day + shift))
}

export type TaxedTransaction = { id: string; date: string; amount: number; label: string }

type State = {
  entries: TreasuryEntry[]
  /** Autónomo payments (Taxes, no reserve): positive. */
  autonomo: { transactionId: string; date: string; amount: number }[]
  /** Invoices as they landed: earned is each one minus its VAT, plus its withheld IRPF. */
  invoices: { transactionId: string; date: string; received: number }[]
  next: number
}

let state: State | undefined

function entriesFor(transaction: TaxedTransaction, details: TaxDetails, next: () => string): TreasuryEntry[] {
  const entry = (type: TreasuryEntry['type'], tax: Tax, amount: number): TreasuryEntry =>
    ({ id: next(), date: transaction.date, type, tax, amount: round2(amount), transactionId: transaction.id, label: transaction.label })
  const out: TreasuryEntry[] = []
  if (details.invoice) {
    out.push(entry('vat_collected', 'vat', details.invoice.vat))
    out.push(entry('irpf_withheld', 'irpf', details.invoice.irpfWithheld))
    out.push(entry('irpf_set_aside', 'irpf', details.invoice.irpfSetAside))
  }
  if (details.taxPayment) out.push(entry(details.taxPayment === 'vat' ? 'vat_paid' : 'irpf_paid', details.taxPayment, -Math.abs(transaction.amount)))
  if (details.business) {
    const relief = businessRelief(transaction.amount, details.business, DEFAULT_RATES)
    if (details.business.includesVat) out.push(entry('vat_deductible', 'vat', -relief.vat))
    if (details.business.deductible) out.push(entry('irpf_deduction', 'irpf', -relief.irpf))
  }
  return out
}

function seed(): State {
  const fresh: State = { entries: [], autonomo: [], invoices: [], next: 1 }
  const next = () => `te-${fresh.next++}`
  const invoice = (id: string, date: string, received: number, label: string) => {
    const { vat, irpfWithheld, irpfSetAside } = invoiceBreakdown(received)
    fresh.entries.push(...entriesFor({ id, date, amount: received, label }, { invoice: { vat, irpfWithheld, irpfSetAside }, taxPayment: null, business: null }, next))
    fresh.invoices.push({ transactionId: id, date, received })
  }
  const business = (id: string, date: string, amount: number, label: string) =>
    fresh.entries.push(...entriesFor({ id, date, amount, label }, { invoice: null, taxPayment: null, business: { includesVat: true, deductible: true } }, next))
  const payment = (id: string, date: string, tax: Tax, amount: number, label: string) =>
    fresh.entries.push(...entriesFor({ id, date, amount: -amount, label }, { invoice: null, taxPayment: tax, business: null }, next))

  invoice('tx-y-invoice-1', ago(10, 10), 5300, 'Client invoice FRA 2026-001')
  invoice('tx-y-invoice-2', ago(7, 12), 8480, 'Client invoice FRA 2026-005')
  business('tx-y-laptop', ago(6, 15), -1210, 'MacBook Air')
  invoice('tx-y-invoice-3', ago(4, 8), 4240, 'Client invoice FRA 2026-009')
  fresh.entries.push({ id: next(), date: ago(3, 28), type: 'adjustment', tax: 'irpf', amount: 50, transactionId: null, label: 'Extra for the annual return' })
  payment('tx-y-303', ago(2, 20), 'vat', 3360, 'AEAT Modelo 303 Q3')
  payment('tx-y-130', ago(2, 20), 'irpf', 2250, 'AEAT Modelo 130 Q3')
  invoice('tx-prev-invoice', designDate(4, -1), 3180, 'Client invoice')
  business('tx-prev-coworking', designDate(5, -1), -242, 'Coworking')
  invoice('tx-client-invoice', designDate(4), 15000, 'Client invoice')
  for (let months = 11; months >= 1; months--) {
    fresh.autonomo.push({ transactionId: months === 1 ? 'tx-prev-tgss' : `tx-y-tgss-${months}`, date: ago(months, 1), amount: 330.75 })
  }
  return fresh
}

const mockState = () => (state ??= seed())

const thisYear = (date: string) => date.startsWith(String(new Date().getFullYear()))

export function mockReserves(): Record<Tax, number> {
  return reservesOf(mockState().entries)
}

export function mockTreasury(): Treasury {
  const account = mockAccounts().find((entry) => entry.role === 'treasury') ?? null
  const reserves = mockReserves()
  const year = mockState().entries.filter((entry) => thisYear(entry.date))
  const total = (type: TreasuryEntry['type']) => round2(year.filter((entry) => entry.type === type).reduce((sum, entry) => sum + Math.abs(entry.amount), 0))
  const vatCollected = total('vat_collected')
  const irpfWithheld = total('irpf_withheld')
  const received = round2(mockState().invoices.filter((invoice) => thisYear(invoice.date)).reduce((sum, invoice) => sum + invoice.received, 0))
  return {
    accountId: account?.id ?? null,
    institution: account?.institution ?? null,
    balance: account?.balance ?? null,
    reserves,
    available: account ? round2(account.balance - reserves.vat - reserves.irpf) : null,
    rates: { ...DEFAULT_RATES },
    year: {
      earned: round2(received - vatCollected + irpfWithheld),
      irpfWithheld,
      irpfSetAside: total('irpf_set_aside'),
      irpfDeductions: total('irpf_deduction'),
      autonomo: round2(mockState().autonomo.filter((payment) => thisYear(payment.date)).reduce((sum, payment) => sum + payment.amount, 0)),
      vatCollected,
      vatPaid: total('vat_paid'),
      vatDeductible: total('vat_deductible'),
      months: mockMonths(),
    },
  }
}

/** January to this month: each month's earned (invoices before VAT, plus withheld IRPF), IRPF and Autónomo. */
export function mockMonths(today = new Date()): TreasuryMonth[] {
  const { entries, invoices, autonomo } = mockState()
  const sum = (values: number[]) => round2(values.reduce((total, value) => total + value, 0))
  return Array.from({ length: today.getMonth() + 1 }, (_, index) => {
    const month = `${today.getFullYear()}-${pad(index + 1)}`
    const inMonth = <T extends { date: string }>(list: readonly T[]) => list.filter((item) => item.date.startsWith(month))
    const monthEntries = inMonth(entries)
    const of = (transactionId: string, type: TreasuryEntry['type']) =>
      entries.find((entry) => entry.transactionId === transactionId && entry.type === type)?.amount ?? 0
    return {
      month,
      earned: sum(inMonth(invoices).map((invoice) => invoice.received - of(invoice.transactionId, 'vat_collected') + of(invoice.transactionId, 'irpf_withheld'))),
      irpf: sum(monthEntries.filter((entry) => ['irpf_withheld', 'irpf_set_aside', 'irpf_deduction'].includes(entry.type)).map((entry) => entry.amount)),
      autonomo: sum(inMonth(autonomo).map((payment) => payment.amount)),
    }
  })
}

/** Newest first (reserve movements only), `limit` at a time, after the entry `before`. */
export function mockEntries(limit: number, before: string | null): EntriesPage {
  const all = mockState().entries
    .filter((entry) => entry.type !== 'irpf_withheld')
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.index - a.index)
    .map(({ entry }) => entry)
  const start = before ? all.findIndex((entry) => entry.id === before) + 1 : 0
  if (before && start === 0) throw new HttpError(400, 'Unknown entry')
  return { items: all.slice(start, start + limit), hasMore: start + limit < all.length }
}

export function mockAdjust(tax: Tax, amount: number, note: string | null): Treasury {
  if (!amount) throw new HttpError(400, 'amount must not be 0')
  const current = mockState()
  current.entries.push({ id: `te-${current.next++}`, date: iso(new Date()), type: 'adjustment', tax, amount: round2(amount), transactionId: null, label: note?.trim() || 'Adjustment' })
  return mockTreasury()
}

/**
 * Replaces what `transaction` means for the reserves. `autonomo`: a Taxes payment with no reserve
 * (left as it was when not given).
 */
export function mockFileTax(transaction: TaxedTransaction, details: TaxDetails, autonomo?: boolean): void {
  const current = mockState()
  const wasAutonomo = current.autonomo.some((payment) => payment.transactionId === transaction.id)
  mockUnfileTax(transaction.id)
  autonomo ??= wasAutonomo
  current.entries.push(...entriesFor(transaction, details, () => `te-${current.next++}`))
  if (details.invoice) current.invoices.push({ transactionId: transaction.id, date: transaction.date, received: transaction.amount })
  if (autonomo) current.autonomo.push({ transactionId: transaction.id, date: transaction.date, amount: Math.abs(transaction.amount) })
}

export function mockUnfileTax(transactionId: string): void {
  const current = mockState()
  current.entries = current.entries.filter((entry) => entry.transactionId !== transactionId)
  current.autonomo = current.autonomo.filter((payment) => payment.transactionId !== transactionId)
  current.invoices = current.invoices.filter((invoice) => invoice.transactionId !== transactionId)
}

/** The tax details the entries say `transactionId` has; `null` when none. */
export function mockTaxOf(transactionId: string): TaxDetails | null {
  const entries = mockState().entries.filter((entry) => entry.transactionId === transactionId)
  if (!entries.length) return null
  const amount = (type: TreasuryEntry['type']) => entries.find((entry) => entry.type === type)?.amount
  const vat = amount('vat_collected')
  const paid = entries.find((entry) => entry.type === 'vat_paid' || entry.type === 'irpf_paid')
  const includesVat = amount('vat_deductible') !== undefined
  const deductible = amount('irpf_deduction') !== undefined
  return {
    invoice: vat === undefined ? null : { vat, irpfWithheld: amount('irpf_withheld') ?? 0, irpfSetAside: amount('irpf_set_aside') ?? 0 },
    taxPayment: paid ? paid.tax : null,
    business: includesVat || deductible ? { includesVat, deductible } : null,
  }
}
