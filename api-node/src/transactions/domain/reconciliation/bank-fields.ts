import {
  TransactionData,
  TransactionDirection,
} from 'src/banking/domain/IBanking-provider.interface'
import { normalizeDescription } from './normalize'
import { toIsoDate } from './dates'

/** Everything sync owns on a transaction row, derived from one bank transaction. */
export interface BankFields {
  entryReference: string | null
  bankStatus: string
  fingerprint: string
  amount: number
  currency: string
  direction: TransactionDirection
  /** When it happened (YYYY-MM-DD): value date, else transaction date, else booking date. */
  date: string
  valueDate: string | null
  bookingDate: string | null
  transactionDate: string | null
  description: string
  creditorName: string | null
  debtorName: string | null
  counterpartIban: string | null
}

export interface FingerprintParts {
  date: string
  direction: TransactionDirection
  amount: number
  currency: string
  normalizedDescription: string
}

/**
 * Reporting-date policy: prefer value date, then transaction date, then
 * booking date. Value date is not universally the purchase date; retain the
 * source dates separately so this policy can change without losing them.
 */
export function happenedOn(tx: TransactionData, now: Date): string {
  return tx.valueDate ?? tx.transactionDate ?? tx.bookingDate ?? toIsoDate(now)
}

/**
 * Identity of a transaction that has no bank id yet. Human-readable on
 * purpose: it doubles as the stored bank snapshot that near-identical
 * matching reads back (see parseFingerprint), and it is easy to debug.
 * Normalized descriptions never contain '|'.
 */
export function buildFingerprint(parts: FingerprintParts): string {
  return [
    parts.date,
    parts.direction,
    String(parts.amount),
    parts.currency,
    parts.normalizedDescription,
  ].join('|')
}

export function parseFingerprint(fingerprint: string): FingerprintParts | null {
  const [date, direction, amount, currency, ...rest] = fingerprint.split('|')
  if (
    !date ||
    (direction !== 'CRDT' && direction !== 'DBIT') ||
    !amount ||
    !currency
  )
    return null
  return {
    date,
    direction,
    amount: parseFloat(amount),
    currency,
    normalizedDescription: rest.join('|'),
  }
}

export function toBankFields(tx: TransactionData, now: Date): BankFields {
  if (
    !Number.isFinite(tx.amount) ||
    tx.amount < 0 ||
    !['CRDT', 'DBIT'].includes(tx.direction) ||
    !tx.currency
  ) {
    throw new Error('Invalid bank transaction amount, currency or direction')
  }
  const dates = [tx.valueDate, tx.transactionDate, tx.bookingDate].filter(
    (date): date is string => !!date
  )
  if (
    !dates.length ||
    dates.some(
      (date) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ||
        new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
    )
  ) {
    throw new Error(
      'Missing or invalid bank transaction date; cannot reconcile reliably'
    )
  }
  const date = happenedOn(tx, now)
  return {
    entryReference: tx.entryReference ?? null,
    bankStatus: tx.status,
    fingerprint: buildFingerprint({
      date,
      direction: tx.direction,
      amount: tx.amount,
      currency: tx.currency,
      normalizedDescription: normalizeDescription(tx.description),
    }),
    amount: tx.amount,
    currency: tx.currency,
    direction: tx.direction,
    date,
    valueDate: tx.valueDate ?? null,
    bookingDate: tx.bookingDate ?? null,
    transactionDate: tx.transactionDate ?? null,
    description: tx.description,
    creditorName: tx.creditorName ?? null,
    debtorName: tx.debtorName ?? null,
    counterpartIban: tx.counterpartIban ?? null,
  }
}
