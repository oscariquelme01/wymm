import { mockClone, mockDelay } from '@shared/api'
import { queueLeftSchema, type QueueLeft, type ResolveBody } from '../model/catch-up.schema'
import { mockResolve } from './catch-up-state.mock'

/** Mock of `resolveCatchUpItem`, for `npm run dev:mock`: files it and applies its reserve effects. */
export async function resolveCatchUpItemMock(itemId: string, body: ResolveBody): Promise<QueueLeft> {
  await mockDelay()
  return queueLeftSchema.parse({ left: mockResolve(itemId, mockClone(body)) })
}
