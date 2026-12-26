import { mockDelay } from '@shared/api'
import { catchUpCountSchema, type CatchUpCount } from '../model/catch-up-count.schema'

/** Mock of `getCatchUpCount`, for `npm run dev:mock`: the design's 10 to review. */
export async function getCatchUpCountMock(): Promise<CatchUpCount> {
  await mockDelay()
  return catchUpCountSchema.parse({ count: 10 })
}
