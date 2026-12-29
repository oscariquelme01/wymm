import { describe, expect, it } from 'vitest'
import { connectAccountMock, listAccountsMock, updateAccountRoleMock } from '@entities/account/api/accounts.mock'
import { mockBanks } from '@entities/account/api/accounts-state.mock'

describe('accounts mock', () => {
  it('allows one treasury account, and connects banks with no role', async () => {
    await expect(updateAccountRoleMock('acc-needs', 'treasury')).rejects.toMatchObject({ status: 409, message: 'Sabadell is already the treasury account: change its role first' })
    expect(await updateAccountRoleMock('acc-needs', 'wants')).toMatchObject({ role: 'wants' })

    expect(await connectAccountMock('N26', 'DE')).toBeNull()
    expect((await listAccountsMock()).at(-1)).toMatchObject({ institution: 'N26', role: null, iban: null })
    await expect(connectAccountMock('N26', 'ES')).rejects.toMatchObject({ status: 400 })
  })

  it('has banks per country, and none elsewhere', () => {
    expect(mockBanks('ES')).toHaveLength(10)
    for (const country of ['PT', 'FR', 'DE', 'IT']) expect(mockBanks(country).length).toBeGreaterThanOrEqual(3)
    expect(mockBanks('NL')).toEqual([])
    expect(mockBanks('PT')[0]).toMatchObject({ country: 'PT' })
  })
})
