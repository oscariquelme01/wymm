import { mockClone, mockDelay } from '@shared/api'
import type { GroupPatch, TransactionPatch } from '../model/activity.schema'
import { mockDeleteGroup, mockPatchGroup, mockPatchTransaction } from './activity-state.mock'

// Mocks of the edits in `edit-activity.ts`, for `npm run dev:mock`.

export async function updateTransactionMock(id: string, patch: TransactionPatch): Promise<void> {
  await mockDelay(150)
  mockPatchTransaction(id, mockClone(patch))
}

export async function updateGroupMock(id: string, patch: GroupPatch): Promise<void> {
  await mockDelay(150)
  mockPatchGroup(id, mockClone(patch))
}

export async function deleteGroupMock(id: string): Promise<void> {
  await mockDelay(150)
  mockDeleteGroup(id)
}
