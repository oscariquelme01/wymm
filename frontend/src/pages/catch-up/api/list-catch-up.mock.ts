import { mockClone, mockDelay } from '@shared/api'
import { catchUpListSchema, type CatchUpItem } from '../model/catch-up.schema'
import { mockQueue } from './catch-up-state.mock'

/** Mock of `listCatchUp`, for `npm run dev:mock`. */
export async function listCatchUpMock(): Promise<CatchUpItem[]> {
  await mockDelay()
  return catchUpListSchema.parse({ items: mockClone(mockQueue()) }).items
}
