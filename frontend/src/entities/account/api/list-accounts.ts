import { fetchValidatedJson } from '@shared/api'
import { accountListSchema, type Account } from '../model/account.schema'
import { listAccountsMock } from './list-accounts.mock'

export function listAccounts(): Promise<Account[]> {
  if (import.meta.env.MODE === 'mock') return listAccountsMock()
  return fetchValidatedJson('/accounts', accountListSchema)
}
