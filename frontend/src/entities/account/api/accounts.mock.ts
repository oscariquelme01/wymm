import { mockClone, mockDelay } from '@shared/api'
import { accountListSchema, accountSchema, type Account, type AccountRole } from '../model/account.schema'
import { bankListSchema, type Bank } from '../model/bank.schema'
import { mockAccounts, mockBanks, mockConnect, mockSetRole } from './accounts-state.mock'

// Mocks of `accounts.ts`, for `npm run dev:mock`.

export async function listAccountsMock(): Promise<Account[]> {
  await mockDelay()
  return accountListSchema.parse(mockClone(mockAccounts()))
}

export async function updateAccountRoleMock(id: string, role: AccountRole | null): Promise<Account> {
  await mockDelay(200)
  return accountSchema.parse(mockClone(mockSetRole(id, role)))
}

export async function listBanksMock(country: string): Promise<Bank[]> {
  // The upstream call can be slow: long enough to see the loading rows.
  await mockDelay(700)
  return bankListSchema.parse(mockBanks(country))
}

export async function connectAccountMock(institutionId: string, country: string): Promise<null> {
  await mockDelay()
  mockConnect(institutionId, country)
  return null
}
