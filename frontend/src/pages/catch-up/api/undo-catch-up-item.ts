import { sendJson } from '@shared/api'
import { queueLeftSchema, type QueueLeft } from '../model/catch-up.schema'
import { undoCatchUpItemMock } from './undo-catch-up-item.mock'

/** Puts a filed item back exactly as it was before review. */
export function undoCatchUpItem(itemId: string): Promise<QueueLeft> {
  if (import.meta.env.MODE === 'mock') return undoCatchUpItemMock(itemId)
  return sendJson(`/catch-up/${encodeURIComponent(itemId)}/undo`, 'POST', undefined, queueLeftSchema)
}
