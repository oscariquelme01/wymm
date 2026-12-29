import { mockDelay } from '@shared/api'
import { entriesPageSchema, treasurySchema, type EntriesPage, type Tax, type Treasury } from '../model/treasury.schema'
import { mockAdjust, mockEntries, mockTreasury } from './treasury-state.mock'

// Mocks of `treasury.ts`, for `npm run dev:mock`.

export async function getTreasuryMock(): Promise<Treasury> {
  await mockDelay()
  return treasurySchema.parse(mockTreasury())
}

export async function listTreasuryEntriesMock(limit: number, before: string | null): Promise<EntriesPage> {
  await mockDelay()
  return entriesPageSchema.parse(structuredClone(mockEntries(limit, before)))
}

export async function adjustReserveMock(tax: Tax, amount: number, note: string | null): Promise<Treasury> {
  await mockDelay(200)
  return treasurySchema.parse(mockAdjust(tax, amount, note))
}
