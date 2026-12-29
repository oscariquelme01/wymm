import { mockDelay } from '@shared/api'
import { catchUpCountSchema, type CatchUpCount } from '../model/catch-up-count.schema'

/**
 * Mock of `getCatchUpCount`, for `npm run dev:mock`: the length of the catch-up page's mock queue
 * at start (13). Catch up then keeps the badge in step (`setCount`).
 */
export async function getCatchUpCountMock(): Promise<CatchUpCount> {
  await mockDelay()
  return catchUpCountSchema.parse({ count: 13 })
}
