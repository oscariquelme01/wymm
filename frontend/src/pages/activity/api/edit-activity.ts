import { sendCommand } from '@shared/api'
import type { GroupPatch, TransactionPatch } from '../model/activity.schema'
import { deleteGroupMock, updateGroupMock, updateTransactionMock } from './edit-activity.mock'

// The existing edit endpoints. Their answers aren't read: Activity refetches the month after.

export function updateTransaction(id: string, patch: TransactionPatch): Promise<void> {
  if (import.meta.env.MODE === 'mock') return updateTransactionMock(id, patch)
  return sendCommand(`/transactions/${encodeURIComponent(id)}`, 'PATCH', patch)
}

/** Fails when it would leave fewer than two transactions: delete the group then. */
export function updateGroup(id: string, patch: GroupPatch): Promise<void> {
  if (import.meta.env.MODE === 'mock') return updateGroupMock(id, patch)
  return sendCommand(`/groups/${encodeURIComponent(id)}`, 'PATCH', patch)
}

/** Dissolves the group: its transactions become rows of their own again. */
export function deleteGroup(id: string): Promise<void> {
  if (import.meta.env.MODE === 'mock') return deleteGroupMock(id)
  return sendCommand(`/groups/${encodeURIComponent(id)}`, 'DELETE')
}
