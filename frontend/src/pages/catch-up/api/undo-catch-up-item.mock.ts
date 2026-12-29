import { mockDelay } from '@shared/api'
import { queueLeftSchema, type QueueLeft } from '../model/catch-up.schema'
import { mockUndo } from './catch-up-state.mock'

/** Mock of `undoCatchUpItem`, for `npm run dev:mock`: back in the queue, effects reverted. */
export async function undoCatchUpItemMock(itemId: string): Promise<QueueLeft> {
  await mockDelay()
  return queueLeftSchema.parse({ left: mockUndo(itemId) })
}
