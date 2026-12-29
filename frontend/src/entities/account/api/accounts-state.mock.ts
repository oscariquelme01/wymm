// The accounts behind every account mock (`npm run dev:mock`): one in-memory list, so a role
// changed in Accounts shows on Home, and a bank "connected" in mock mode appears everywhere.

import { mockReserves } from '@entities/treasury/@x/account'
import { HttpError } from '@shared/api'
import type { Account, AccountRole } from '../model/account.schema'
import type { Bank } from '../model/bank.schema'

// Built on first use: top-level data would stay in production bundles.
let accounts: Account[] | undefined

function state(): Account[] {
  // The design's three. Ids are shared by other mocks that filter by account.
  accounts ??= [
    { id: 'acc-treasury', name: 'Cuenta Expansión', institution: 'Sabadell', iban: 'ES6800810216730001234567', role: 'treasury', balance: 15400, currency: 'EUR', available: 10305.66 },
    { id: 'acc-needs', name: 'Cuenta Online', institution: 'BBVA', iban: 'ES9101820000000000001234', role: 'needs', balance: 1005.84, currency: 'EUR', available: null },
    { id: 'acc-wants', name: 'Cuenta Smart', institution: 'Santander', iban: 'ES8000491500052612345678', role: 'wants', balance: 883.76, currency: 'EUR', available: null },
  ]
  return accounts
}

export const mockAccounts = (): Account[] => state()

/** As `GET /accounts` answers: the Treasury account's `available` is its balance minus the reserves. */
export function mockAccountsWithAvailable(): Account[] {
  const reserves = mockReserves()
  return state().map((account) => ({
    ...account,
    available: account.role === 'treasury' ? Math.round((account.balance - reserves.vat - reserves.irpf) * 100) / 100 : null,
  }))
}

/** Like the API: only one Treasury account, so taking that role from another is a 409. */
export function mockSetRole(id: string, role: AccountRole | null): Account {
  const account = state().find((entry) => entry.id === id)
  if (!account) throw new HttpError(404, 'That account can’t be found.')
  const holder = role === 'treasury' && state().find((entry) => entry.role === 'treasury' && entry.id !== id)
  if (holder) throw new HttpError(409, `${holder.institution} is already the treasury account: change its role first`)
  account.role = role
  return account
}

const banksByCountry = (): Record<string, string[]> => ({
  ES: ['Abanca', 'Bankinter', 'BBVA', 'CaixaBank', 'ING', 'Kutxabank', 'Revolut', 'Sabadell', 'Santander', 'Unicaja'],
  PT: ['Millennium BCP', 'Caixa Geral de Depósitos', 'Novo Banco', 'Banco BPI', 'ActivoBank'],
  FR: ['BNP Paribas', 'Crédit Agricole', 'Société Générale', 'Boursorama', 'La Banque Postale'],
  DE: ['Deutsche Bank', 'Commerzbank', 'N26', 'DKB', 'Sparkasse'],
  IT: ['Intesa Sanpaolo', 'UniCredit', 'Fineco', 'BPER Banca'],
})

/** Per country (ISO 3166 alpha-2); none for countries without banks here. */
export function mockBanks(country: string): Bank[] {
  return (banksByCountry()[country] ?? [])
    .map((name) => ({ name, country, accountTypes: ['card', 'account'], maximumConsentValidity: 7776000 }))
}

/** Instead of a bank's consent page: the account is connected at once, with no role yet (and no IBAN sent). */
export function mockConnect(institutionId: string, country: string): void {
  if (!mockBanks(country).some((bank) => bank.name === institutionId)) throw new HttpError(400, 'That bank isn’t available.')
  state().push({
    id: `acc-${institutionId.toLowerCase().replace(/\W+/g, '-')}-${state().length + 1}`,
    name: 'Cuenta corriente',
    institution: institutionId,
    iban: null,
    role: null,
    balance: 0,
    currency: 'EUR',
    available: null,
  })
}
