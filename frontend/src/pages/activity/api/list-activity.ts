import { fetchValidatedJson, toQuery } from '@shared/api'
import { activityItemSchema, activityListSchema, type ActivityItem } from '../model/activity.schema'
import type { ActivityQuery } from '../model/filters'
import { getActivityItemMock, listActivityMock } from './list-activity.mock'

/** Transactions matching `query`, newest first; a group is one item. */
export async function listActivity(query: ActivityQuery): Promise<ActivityItem[]> {
  if (import.meta.env.MODE === 'mock') return listActivityMock(query)
  return (await fetchValidatedJson(`/activity${toQuery(query)}`, activityListSchema)).items
}

/** One item (`/activity/:id` when it isn't in the list on screen). */
export function getActivityItem(id: string): Promise<ActivityItem> {
  if (import.meta.env.MODE === 'mock') return getActivityItemMock(id)
  return fetchValidatedJson(`/activity/${encodeURIComponent(id)}`, activityItemSchema)
}
