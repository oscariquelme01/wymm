import {
  buildCatchUpItems,
  parseResolveInput,
  planUndo,
  QueueRow,
} from './catch-up-item'

describe('buildCatchUpItems', () => {
  const account = { id: 'acc', institution: 'Santander', role: null }
  const row = (overrides: Partial<QueueRow>): QueueRow => ({
    id: 'x',
    date: '2026-11-07',
    amount: -10,
    description: 'BANK TEXT',
    name: null,
    account,
    group: null,
    proposal: null,
    ...overrides,
  })

  it('one item per ungrouped row and per group, oldest first (date, then id)', () => {
    const group = { id: 'g', name: 'Pizza', anchorTransactionId: null }
    const items = buildCatchUpItems([
      row({ id: 'late', date: '2026-11-09' }),
      row({ id: 'bizum', date: '2026-11-08', amount: 15, group }),
      row({
        id: 'dinner',
        date: '2026-11-07',
        amount: -126,
        description: 'PIZZA REAL',
        group,
      }),
      row({ id: 'b-same-day', date: '2026-11-07' }),
    ])
    expect(items.map((item) => item.id)).toEqual(['b-same-day', 'g', 'late'])
    expect(items[1]).toEqual({
      id: 'g',
      kind: 'group',
      date: '2026-11-07', // the main transaction's (largest amount)
      amount: -111,
      description: 'PIZZA REAL',
      name: 'Pizza',
      account,
      members: [
        expect.objectContaining({ id: 'dinner', amount: -126 }),
        expect.objectContaining({ id: 'bizum', amount: 15 }),
      ],
      proposal: null,
    })
    expect(items[0]).toMatchObject({ kind: 'transaction', members: [] })
  })

  it('a group uses its chosen main transaction', () => {
    const group = { id: 'g', name: null, anchorTransactionId: 'small' }
    const [item] = buildCatchUpItems([
      row({ id: 'big', amount: -100, group }),
      row({ id: 'small', amount: 5, date: '2026-11-10', group }),
    ])
    expect(item.date).toBe('2026-11-10')
  })
})

describe('parseResolveInput', () => {
  const noTax = { invoice: null, taxPayment: null, business: null }

  it('needs exactly one of categoryId or paybackOf', () => {
    expect(parseResolveInput({ name: null, categoryId: 'c' })).toEqual({
      input: { name: null, categoryId: 'c', paybackOf: null, tax: noTax },
    })
    expect(parseResolveInput({ paybackOf: 'e', categoryId: null })).toEqual({
      input: { name: null, categoryId: null, paybackOf: 'e', tax: noTax },
    })
    expect(parseResolveInput({ name: 'x' })).toHaveProperty('error')
    expect(
      parseResolveInput({ categoryId: 'c', paybackOf: 'e' })
    ).toHaveProperty('error')
  })

  it('trims the name; empty is null', () => {
    expect(parseResolveInput({ name: '  Pizza ', categoryId: 'c' })).toEqual({
      input: { name: 'Pizza', categoryId: 'c', paybackOf: null, tax: noTax },
    })
    expect(parseResolveInput({ name: '   ', categoryId: 'c' })).toMatchObject({
      input: { name: null },
    })
  })

  it('rejects wrong types and unknown fields', () => {
    for (const body of [
      null,
      [],
      'x',
      { name: 3, categoryId: 'c' },
      { categoryId: 3 },
      { paybackOf: {} },
      { categoryId: 'c', amount: 1 },
    ]) {
      expect(parseResolveInput(body)).toHaveProperty('error')
    }
  })
})

describe('planUndo', () => {
  const tx = (
    categorized: boolean,
    group: { source: string; anchorTransactionId: string | null } | null
  ) => ({ kind: 'transaction' as const, categorized, group })

  it('a categorized ungrouped transaction is uncategorized', () => {
    expect(planUndo(tx(true, null), 't')).toBe('uncategorize')
    expect(planUndo(tx(false, null), 't')).toBeNull() // already unreviewed
  })

  it('a payback leaves its user group, unless it is the main transaction', () => {
    expect(
      planUndo(tx(false, { source: 'user', anchorTransactionId: 'e' }), 't')
    ).toBe('leave-group')
    expect(
      planUndo(tx(false, { source: 'user', anchorTransactionId: 't' }), 't')
    ).toBeNull()
    expect(
      planUndo(tx(false, { source: 'transfer', anchorTransactionId: 'e' }), 't')
    ).toBeNull()
  })

  it('a categorized group is reopened', () => {
    expect(planUndo({ kind: 'group', categoryId: 'c' }, 'g')).toBe(
      'reopen-group'
    )
    expect(planUndo({ kind: 'group', categoryId: null }, 'g')).toBeNull()
  })
})
