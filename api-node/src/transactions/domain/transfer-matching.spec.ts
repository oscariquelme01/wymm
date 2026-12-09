import { matchTransfer, TransferRow } from './transfer-matching'

describe('matchTransfer', () => {
  const day = (d: number) => new Date(Date.UTC(2026, 11, d))
  let seq = 0
  const row = (overrides: Partial<TransferRow> = {}): TransferRow => ({
    id: `row-${++seq}`,
    accountId: 'santander',
    amount: -500,
    currency: 'EUR',
    date: day(10),
    groupId: null,
    missingSince: null,
    ...overrides,
  })

  it('matches the opposite leg in another account and marks the outgoing one', () => {
    const out = row()
    const into = row({ accountId: 'bbva', amount: 500, date: day(11) })
    expect(matchTransfer(out, [into])).toEqual({
      kind: 'match',
      otherId: into.id,
      outgoingId: out.id,
    })
    // Same result whichever leg arrives first.
    expect(matchTransfer(into, [out])).toEqual({
      kind: 'match',
      otherId: out.id,
      outgoingId: out.id,
    })
  })

  it('works when the pool contains the row itself (as loaded from the database)', () => {
    const out = row()
    const into = row({ accountId: 'bbva', amount: 500 })
    expect(matchTransfer(into, [out, into])).toMatchObject({
      kind: 'match',
      otherId: out.id,
    })
  })

  it('rejects legs going the same direction', () => {
    expect(
      matchTransfer(row(), [row({ accountId: 'bbva', amount: -500 })]).kind
    ).toBe('none')
  })

  it('rejects the same account, other amounts, currencies or too far apart', () => {
    const out = row()
    const pool = [
      row({ amount: 500 }), // same account
      row({ accountId: 'bbva', amount: 500.01 }),
      row({ accountId: 'bbva', amount: 500, currency: 'USD' }),
      row({ accountId: 'bbva', amount: 500, date: day(14) }), // 4 days
    ]
    expect(matchTransfer(out, pool).kind).toBe('none')
    expect(
      matchTransfer(out, [
        row({ accountId: 'bbva', amount: 500, date: day(13) }),
      ]).kind
    ).toBe('match') // exactly 3 days
  })

  it('never re-links a row that is already grouped or missing', () => {
    const out = row()
    expect(
      matchTransfer(out, [
        row({ accountId: 'bbva', amount: 500, groupId: 'g' }),
      ]).kind
    ).toBe('none')
    expect(
      matchTransfer(out, [
        row({ accountId: 'bbva', amount: 500, missingSince: day(12) }),
      ]).kind
    ).toBe('none')
    expect(
      matchTransfer(row({ groupId: 'g' }), [
        row({ accountId: 'bbva', amount: 500 }),
      ]).kind
    ).toBe('none')
  })

  it('two possible legs: ambiguous, nothing guessed', () => {
    const out = row()
    const a = row({ accountId: 'bbva', amount: 500 })
    const b = row({ accountId: 'caixa', amount: 500 })
    expect(matchTransfer(out, [a, b])).toEqual({
      kind: 'ambiguous',
      candidateIds: [a.id, b.id],
    })
  })

  it('must be unique backwards too: the other leg has another candidate', () => {
    const out = row()
    const into = row({ accountId: 'bbva', amount: 500 })
    const sameAgain = row({ accountId: 'caixa', amount: -500, date: day(11) })
    const result = matchTransfer(out, [into, sameAgain])
    expect(result).toEqual({
      kind: 'ambiguous',
      candidateIds: [into.id, sameAgain.id],
    })
  })

  it('the counterpart IBAN picks the account', () => {
    const out = row()
    const bbva = row({ accountId: 'bbva', amount: 500 })
    const caixa = row({ accountId: 'caixa', amount: 500 })
    expect(
      matchTransfer(out, [bbva, caixa], { counterpartAccountId: 'caixa' })
    ).toMatchObject({ kind: 'match', otherId: caixa.id })
  })

  it('ignores zero amounts', () => {
    expect(
      matchTransfer(row({ amount: 0 }), [row({ accountId: 'bbva', amount: 0 })])
        .kind
    ).toBe('none')
  })
})
