import { sendJson } from '@shared/api'
import { queueLeftSchema, type QueueLeft, type ResolveBody } from '../model/catch-up.schema'
import { resolveCatchUpItemMock } from './resolve-catch-up-item.mock'

/** Files an item (Confirm, Accept): from then on it counts. */
export function resolveCatchUpItem(itemId: string, body: ResolveBody): Promise<QueueLeft> {
  if (import.meta.env.MODE === 'mock') return resolveCatchUpItemMock(itemId, body)
  return sendJson(`/catch-up/${encodeURIComponent(itemId)}/resolve`, 'POST', body, queueLeftSchema)
}
