import {
  ActivityItem,
  ActivityRow,
  buildActivityItems,
  matchesFilters,
  parseActivityFilters,
} from './activity-item'

describe('buildActivityItems', () => {
  const santander = { id: 's', institution: 'Santander', role: null }
  const bbva = { id: 'b', institution: 'BBVA', role: 'needs' as const }
  const row = (overrides: Partial<ActivityRow>): ActivityRow => ({
    id: 'x',
    date: '2026-11-07',
    amount: -10,
    description: 'BANK',
    name: null,
    account: santander,
    categoryId: null,
    tax: null,
    group: null,
    ...overrides,
  })

  it('collapses groups into one item in the group category, newest first', () => {
    const group = {
      id: 'g',
      name: 'Dinner',
      categoryId: 'food',
      anchorTransactionId: null,
    }
    const items = buildActivityItems([
      row({ id: 'old', date: '2026-11-01', categoryId: 'salary' }),
      row({
        id: 'bizum',
        date: '2026-11-08',
        amount: 15,
        account: bbva,
        categoryId: 'gifts', // ignored while grouped
        group,
      }),
      row({ id: 'dinner', amount: -126, description: 'RESTAURANT', group }),
      row({ id: 'a-same-day', date: '2026-11-07' }),
    ])
    expect(items.map((item) => item.id)).toEqual(['g', 'a-same-day', 'old'])
    expect(items[0]).toEqual({
      id: 'g',
      kind: 'group',
      date: '2026-11-07',
      amount: -111,
      description: 'RESTAURANT',
      name: 'Dinner',
      categoryId: 'food',
      account: santander,
      members: [
        expect.objectContaining({ id: 'dinner', account: santander }),
        expect.objectContaining({ id: 'bizum', account: bbva }),
      ],
      tax: null,
    })
    expect(items[2]).toMatchObject({
      kind: 'transaction',
      categoryId: 'salary',
      members: [],
    })
  })
})

describe('matchesFilters', () => {
  const item = (overrides: Partial<ActivityItem>): ActivityItem => ({
    id: 'x',
    kind: 'group',
    date: '2026-11-07',
    amount: -111,
    description: 'BANK',
    name: null,
    categoryId: 'food',
    account: { id: 'a', institution: 'Santander', role: null },
    members: [],
    tax: null,
    ...overrides,
  })

  it('judges the item (a group by its date and net amount)', () => {
    const dinner = item({})
    expect(
      matchesFilters(dinner, { from: '2026-11-07', to: '2026-11-07' })
    ).toBe(true)
    expect(matchesFilters(dinner, { from: '2026-11-08' })).toBe(false)
    expect(matchesFilters(dinner, { type: 'out' })).toBe(true)
    expect(matchesFilters(dinner, { type: 'in' })).toBe(false)
    expect(matchesFilters(dinner, { minAmount: 111, maxAmount: 111 })).toBe(
      true
    )
    expect(matchesFilters(dinner, { minAmount: 120 })).toBe(false)
    expect(matchesFilters(dinner, { unreviewed: true })).toBe(false)
    expect(
      matchesFilters(item({ categoryId: null }), { unreviewed: true })
    ).toBe(true)
    // A transfer nets to 0: neither in nor out.
    const transfer = item({ amount: 0 })
    expect(matchesFilters(transfer, { type: 'in' })).toBe(false)
    expect(matchesFilters(transfer, { type: 'out' })).toBe(false)
  })
})

describe('parseActivityFilters', () => {
  it('parses every filter; empty values are absent', () => {
    expect(
      parseActivityFilters({
        from: '2026-11-01',
        to: '2026-11-30',
        type: 'out',
        minAmount: '0',
        maxAmount: '12.5',
        unreviewed: 'true',
        accountId: 'ignored',
      })
    ).toEqual({
      filters: {
        from: '2026-11-01',
        to: '2026-11-30',
        type: 'out',
        minAmount: 0,
        maxAmount: 12.5,
        unreviewed: true,
      },
    })
    expect(parseActivityFilters({ from: '', type: '' })).toEqual({
      filters: {},
    })
  })

  it('rejects bad values with a message', () => {
    for (const query of [
      { from: '2026-13-01' },
      { from: '2026-02-30' },
      { to: 'yesterday' },
      { from: ['2026-11-01', '2026-11-02'] },
      { type: 'both' },
      { minAmount: '-1' },
      { maxAmount: 'abc' },
      { unreviewed: 'yes' },
      { from: '2026-11-02', to: '2026-11-01' },
      { minAmount: '10', maxAmount: '5' },
    ]) {
      const result = parseActivityFilters(query)
      expect(result).toEqual({ error: expect.any(String) as string })
    }
  })
})
