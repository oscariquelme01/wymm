import { fetchValidatedJson, sendJson, toQuery } from '@shared/api'
import { accountListSchema, accountSchema, type Account, type AccountRole } from '../model/account.schema'
import { bankListSchema, consentUrlSchema, type Bank } from '../model/bank.schema'
import { connectAccountMock, listAccountsMock, listBanksMock, updateAccountRoleMock } from './accounts.mock'

export function listAccounts(): Promise<Account[]> {
  if (import.meta.env.MODE === 'mock') return listAccountsMock()
  return fetchValidatedJson('/accounts', accountListSchema)
}

/** 409 when another account already has the role. */
export function updateAccountRole(id: string, role: AccountRole | null): Promise<Account> {
  if (import.meta.env.MODE === 'mock') return updateAccountRoleMock(id, role)
  return sendJson(`/accounts/${encodeURIComponent(id)}`, 'PATCH', { role }, accountSchema)
}

/** The banks that can be connected in `country` (ISO 3166 alpha-2: `ES`). */
export function listBanks(country: string): Promise<Bank[]> {
  if (import.meta.env.MODE === 'mock') return listBanksMock(country)
  return fetchValidatedJson(`/banking/list-banks${toQuery({ country })}`, bankListSchema)
}

/**
 * Starts connecting a bank: the consent page to send the browser to, which comes back to the app
 * when done. `null` in mock mode, where the account is connected on the spot instead.
 */
export async function connectAccount(institutionId: string, country: string): Promise<string | null> {
  if (import.meta.env.MODE === 'mock') return connectAccountMock(institutionId, country)
  return (await sendJson('/auth/connect-account', 'POST', { institutionId, country }, consentUrlSchema)).url
}
