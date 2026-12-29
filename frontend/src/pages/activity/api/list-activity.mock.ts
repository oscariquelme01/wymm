import { mockClone, mockDelay } from '@shared/api'
import { activityItemSchema, activityListSchema, type ActivityItem } from '../model/activity.schema'
import type { ActivityQuery } from '../model/filters'
import { mockActivity, mockActivityItem } from './activity-state.mock'

/** Mock of `listActivity`, for `npm run dev:mock`. */
export async function listActivityMock(query: ActivityQuery): Promise<ActivityItem[]> {
  await mockDelay()
  return activityListSchema.parse({ items: mockClone(mockActivity(query)) }).items
}

/** Mock of `getActivityItem`, for `npm run dev:mock`. */
export async function getActivityItemMock(id: string): Promise<ActivityItem> {
  await mockDelay(150)
  return activityItemSchema.parse(mockClone(mockActivityItem(id)))
}
