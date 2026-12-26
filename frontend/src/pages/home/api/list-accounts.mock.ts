import { mockClone, mockDelay } from '@shared/api'
import { accountListSchema, type Account } from '../model/account.schema'

// The design's three accounts. Ids are shared by other mocks that filter by account.
export const accountsMock: readonly Account[] = [
  { id: 'acc-treasury', name: 'Cuenta Expansión', institution: 'Sabadell', role: 'treasury', balance: 15400, currency: 'EUR', available: 10305.66 },
  { id: 'acc-needs', name: 'Cuenta Online', institution: 'BBVA', role: 'needs', balance: 1005.84, currency: 'EUR', available: null },
  { id: 'acc-wants', name: 'Cuenta Smart', institution: 'Santander', role: 'wants', balance: 883.76, currency: 'EUR', available: null },
]

/** Mock of `listAccounts`, for `npm run dev:mock`. */
export async function listAccountsMock(): Promise<Account[]> {
  await mockDelay()
  return accountListSchema.parse(mockClone(accountsMock))
}
