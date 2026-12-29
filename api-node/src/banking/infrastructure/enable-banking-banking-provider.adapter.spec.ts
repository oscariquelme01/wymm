jest.mock('src/config/env', () => ({
  env: { enableBanking: { baseUrl: 'https://example.test' } },
}))
// HTTP/signing are replaced in these pagination/mapping tests.
jest.mock('jose', () => ({ SignJWT: jest.fn() }))

import { EnableBankingBankingProviderAdapter } from './enable-banking-banking-provider.adapter'

describe('transaction fetch', () => {
  const raw = {
    status: 'BOOK',
    entry_reference: 'stable',
    transaction_id: 'unstable-detail-handle',
    transaction_amount: { amount: '6.47', currency: 'EUR' },
    credit_debit_indicator: 'DBIT',
    value_date: '2026-12-07',
    booking_date: '2026-12-09',
    remittance_information: ['Ice cream'],
  }
  const setup = () => {
    const adapter = new EnableBankingBankingProviderAdapter()
    const request = jest.fn()
    Object.defineProperty(adapter, 'makeRequest', { value: request })
    return { adapter, request }
  }

  it('follows continuation keys through empty pages and preserves the date filter', async () => {
    const { adapter, request } = setup()
    request
      .mockResolvedValueOnce({ transactions: [], continuation_key: 'next' })
      .mockResolvedValueOnce({ transactions: [raw] })
    const rows = await adapter.getTransactions('account', {
      from: new Date('2026-11-24Z'),
    })
    expect(request).toHaveBeenNthCalledWith(
      1,
      '/accounts/account/transactions?date_from=2026-11-24',
      'GET'
    )
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/accounts/account/transactions?date_from=2026-11-24&continuation_key=next',
      'GET'
    )
    expect(rows[0]).toMatchObject({
      entryReference: 'stable',
      status: 'BOOK',
      amount: 6.47,
      bookingDate: '2026-12-09',
      valueDate: '2026-12-07',
    })
  })

  it('keeps pending and id-less entries, skips INFO', async () => {
    const { adapter, request } = setup()
    request.mockResolvedValueOnce({
      transactions: [
        { ...raw, status: 'PDNG', entry_reference: undefined },
        { ...raw, entry_reference: undefined },
        { ...raw, status: 'INFO' },
      ],
    })
    const rows = await adapter.getTransactions('account')
    expect(rows.map((row) => row.status)).toEqual(['PDNG', 'BOOK'])
    expect(rows.every((row) => row.entryReference === undefined)).toBe(true)
    expect(request).toHaveBeenCalledWith(
      '/accounts/account/transactions?',
      'GET'
    )
  })

  it('rejects the whole fetch when a later page is rate limited', async () => {
    const { adapter, request } = setup()
    request
      .mockResolvedValueOnce({ transactions: [raw], continuation_key: 'next' })
      .mockResolvedValueOnce({
        code: 429,
        error: 'RATE_LIMIT',
        message: '',
        detail: '',
      })
    await expect(adapter.getTransactions('account')).rejects.toThrow(
      'rate limited'
    )
  })
})

describe('connecting a bank', () => {
  const setup = () => {
    const adapter = new EnableBankingBankingProviderAdapter()
    const request = jest.fn()
    Object.defineProperty(adapter, 'makeRequest', { value: request })
    return { adapter, request }
  }
  const santander = {
    name: 'Santander',
    country: 'ES',
    psu_types: ['personal', 'business'],
    maximum_consent_validity: 7776000,
  }

  it('lists the banks of one country', async () => {
    const { adapter, request } = setup()
    request.mockResolvedValueOnce({ aspsps: [santander] })
    expect(await adapter.listAvailableBanks('ES')).toEqual([
      {
        name: 'Santander',
        country: 'ES',
        accountTypes: ['personal', 'business'],
        maximumConsentValidity: 7776000,
      },
    ])
    expect(request).toHaveBeenCalledWith('/aspsps?country=ES', 'GET')
  })

  it('asks for a personal login and passes the state through', async () => {
    const { adapter, request } = setup()
    request
      .mockResolvedValueOnce({ aspsps: [santander] })
      .mockResolvedValueOnce({ url: 'https://bank.test/login' })
    expect(await adapter.startBankAuth('Santander', 'ES', 'nonce')).toBe(
      'https://bank.test/login'
    )
    const [path, method, body] = request.mock.calls[1] as [
      string,
      string,
      Record<string, unknown>,
    ]
    expect([path, method]).toEqual(['/auth', 'POST'])
    expect(body).toMatchObject({
      aspsp: { name: 'Santander', country: 'ES' },
      psu_type: 'personal',
      state: 'nonce',
    })
    expect(body).not.toHaveProperty('psu_types')
  })

  it('maps accounts: IBAN without spaces or null, institution falls back to the bank', async () => {
    const { adapter, request } = setup()
    request.mockResolvedValueOnce({
      session_id: 'session',
      access: { valid_until: '2027-03-01T00:00:00Z' },
      aspsp: { name: 'Santander', country: 'ES' },
      accounts: [
        {
          uid: 'uid-1',
          identification_hash: 'hash-1',
          name: 'Cuenta Nómina',
          currency: 'EUR',
          account_id: { iban: 'ES91 2100 0418 4502 0005 1332' },
          account_servicer: { name: 'Banco Santander S.A.' },
        },
        { uid: 'uid-2', identification_hash: 'hash-2', name: 'Tarjeta' },
      ],
    })
    const session = await adapter.authorizeSession('code')
    expect(session.accountsData).toEqual([
      {
        id: 'uid-1',
        identificationHash: 'hash-1',
        name: 'Cuenta Nómina',
        currency: 'EUR',
        iban: 'ES9121000418450200051332',
        institution: 'Banco Santander S.A.',
      },
      {
        id: 'uid-2',
        identificationHash: 'hash-2',
        name: 'Tarjeta',
        currency: undefined,
        iban: null,
        institution: 'Santander',
      },
    ])
  })
})
