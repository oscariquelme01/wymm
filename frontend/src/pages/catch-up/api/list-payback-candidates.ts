import { fetchValidatedJson, toQuery } from '@shared/api'
import { paybackCandidateListSchema, type PaybackCandidate } from '../model/catch-up.schema'
import { listPaybackCandidatesMock } from './list-payback-candidates.mock'

export type PaybackCandidatesQuery = { q?: string; limit?: number }

/** Expenses an inflow could pay back, newest first. */
export function listPaybackCandidates(itemId: string, query: PaybackCandidatesQuery): Promise<PaybackCandidate[]> {
  if (import.meta.env.MODE === 'mock') return listPaybackCandidatesMock(itemId, query)
  return fetchValidatedJson(`/catch-up/${encodeURIComponent(itemId)}/payback-candidates${toQuery(query)}`, paybackCandidateListSchema)
}
