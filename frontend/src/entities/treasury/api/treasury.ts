import { fetchValidatedJson, sendJson, toQuery } from '@shared/api'
import { entriesPageSchema, treasurySchema, type EntriesPage, type Tax, type Treasury } from '../model/treasury.schema'
import { adjustReserveMock, getTreasuryMock, listTreasuryEntriesMock } from './treasury.mock'

export function getTreasury(): Promise<Treasury> {
  if (import.meta.env.MODE === 'mock') return getTreasuryMock()
  return fetchValidatedJson('/treasury', treasurySchema)
}

/** Reserve movements, newest first: `limit` of them after the entry `before`. */
export function listTreasuryEntries({ limit = 20, before = null }: { limit?: number; before?: string | null } = {}): Promise<EntriesPage> {
  if (import.meta.env.MODE === 'mock') return listTreasuryEntriesMock(limit, before)
  return fetchValidatedJson(`/treasury/entries${toQuery({ limit, before })}`, entriesPageSchema)
}

/** Moves a reserve by hand (signed, not 0). Answers the treasury as it is after. */
export function adjustReserve(tax: Tax, amount: number, note: string | null): Promise<Treasury> {
  if (import.meta.env.MODE === 'mock') return adjustReserveMock(tax, amount, note)
  return sendJson('/treasury/adjustments', 'POST', { tax, amount, note }, treasurySchema)
}
