import { mockClone, mockDelay } from '@shared/api'
import { paybackCandidateListSchema, type PaybackCandidate } from '../model/catch-up.schema'
import { mockPaybackCandidates } from './catch-up-state.mock'
import type { PaybackCandidatesQuery } from './list-payback-candidates'

/** Mock of `listPaybackCandidates`, for `npm run dev:mock`. */
export async function listPaybackCandidatesMock(itemId: string, { q = '', limit = 5 }: PaybackCandidatesQuery): Promise<PaybackCandidate[]> {
  await mockDelay(150)
  return paybackCandidateListSchema.parse(mockClone(mockPaybackCandidates(itemId, q, limit)))
}
