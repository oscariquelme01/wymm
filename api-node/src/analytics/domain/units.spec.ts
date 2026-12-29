import { CategoryTree } from 'src/categories/domain/category-tree'
import {
  AnalyticsRow,
  bucketOf,
  buildUnits,
  summarize,
  timeseries,
} from './units'

/**
 * The worked examples of the "Grouping and categories" spec, as fixtures.
 */
describe('analytics units', () => {
  const categories = [
    { id: 'food', parentId: null, kind: 'expense' as const },
    { id: 'restaurants', parentId: 'food', kind: null },
    { id: 'shopping', parentId: null, kind: 'expense' as const },
    { id: 'income', parentId: null, kind: 'income' as const },
    { id: 'salary', parentId: 'income', kind: null },
    { id: 'transfers', parentId: null, kind: 'excluded' as const },
  ]
  const tree = new CategoryTree(categories)
  const ids = categories.map((c) => c.id)

  let seq = 0
  const row = (overrides: Partial<AnalyticsRow> = {}): AnalyticsRow => ({
    id: `t${++seq}`,
    amount: -10,
    currency: 'EUR',
    date: '2026-11-07',
    categoryId: null,
    missing: false,
    tax: null,
    group: null,
    ...overrides,
  })
  const group = (
    id: string,
    categoryId: string | null,
    anchorTransactionId: string | null = null
  ) => ({ id, categoryId, anchorTransactionId })
  const run = (rows: AnalyticsRow[], options = {}) =>
    summarize(buildUnits(rows), tree, ids, options)
  const category = (summary: ReturnType<typeof run>, id: string) =>
    summary.byCategory.find((c) => c.categoryId === id)!

  it('the pizza dinner: €126 minus €66.16 of Bizums is €59.84 of Food & Dining', () => {
    const g = group('pizza', 'restaurants')
    const summary = run([
      row({ amount: -126, group: g }),
      ...[15, 13.5, 13.33, 13.33, 11].map((amount) =>
        row({ amount, date: '2026-11-08', categoryId: 'income', group: g })
      ),
    ])
    expect(summary).toMatchObject({ spending: 59.84, income: 0, net: -59.84 })
    expect(category(summary, 'restaurants').own.spending).toBe(59.84)
    expect(category(summary, 'food').own.spending).toBe(0)
    expect(category(summary, 'food').total.spending).toBe(59.84) // subcategories roll up
  })

  it('ungrouped Bizums in an expense category reduce spending, not income', () => {
    const summary = run([
      row({ amount: -100, categoryId: 'restaurants' }),
      ...[20, 20, 20, 20].map((amount) =>
        row({ amount, categoryId: 'restaurants' })
      ),
    ])
    expect(summary).toMatchObject({ spending: 20, income: 0 })
  })

  it('a refund in another month: grouped nets to 0, ungrouped is negative spending', () => {
    const purchase = row({
      amount: -80,
      date: '2026-10-20',
      categoryId: 'shopping',
    })
    const refund = row({
      amount: 80,
      date: '2026-11-03',
      categoryId: 'shopping',
    })
    const november = { from: '2026-11-01', to: '2026-11-30' }
    const october = { from: '2026-10-01', to: '2026-10-31' }

    expect(run([purchase, refund], october).spending).toBe(80)
    expect(run([purchase, refund], november).spending).toBe(-80)

    const g = group('refund', 'shopping')
    const grouped = [
      { ...purchase, group: g },
      { ...refund, group: g },
    ]
    expect(run(grouped, october)).toMatchObject({ spending: 0, income: 0 })
    expect(run(grouped, november)).toMatchObject({ spending: 0, income: 0 })
  })

  it('a group that comes out positive is income', () => {
    const g = group('tickets', 'restaurants')
    const summary = run([
      row({ amount: -50, group: g }),
      row({ amount: 70, group: g }),
    ])
    expect(summary).toMatchObject({ spending: 0, income: 20 })
    expect(category(summary, 'restaurants').own.income).toBe(20)
  })

  it('income categories count as income; excluded ones as neither', () => {
    const g = group('transfer', 'transfers')
    const summary = run([
      row({ amount: 2495.81, categoryId: 'salary' }),
      row({ amount: -500, group: g }),
      row({ amount: 500, group: g }),
      row({ amount: -300, categoryId: 'transfers' }),
    ])
    expect(summary).toMatchObject({
      income: 2495.81,
      spending: 0,
      excluded: { count: 2, total: -300 },
    })
  })

  it('uncategorized, unknown categories, uncategorized groups and non-EUR are unreviewed', () => {
    const summary = run([
      row({ amount: -12.5 }),
      row({ amount: 1300, categoryId: 'deleted-category' }),
      row({ amount: -5, group: group('g', null) }),
      row({ amount: -3, group: group('g', null) }),
      row({ amount: -40, currency: 'USD', categoryId: 'food' }),
    ])
    expect(summary).toMatchObject({
      income: 0,
      spending: 0,
      unreviewed: { count: 4, total: 1239.5 },
    })
  })

  it('missing rows are ignored, also inside groups', () => {
    const g = group('pizza', 'food')
    const summary = run([
      row({ amount: -126, group: g }),
      row({ amount: 15, group: g, missing: true }),
      row({ amount: -99, categoryId: 'food', missing: true }),
    ])
    expect(summary.spending).toBe(126)
  })

  it('a group counts on its main transaction date (dinner in December, Bizums in January)', () => {
    const g = group('nye', 'food')
    const rows = [
      row({ amount: -200, date: '2026-12-31', group: g }),
      row({ amount: 50, date: '2027-01-01', group: g }),
      row({ amount: 50, date: '2027-01-02', group: g }),
    ]
    expect(run(rows, { from: '2026-12-01', to: '2026-12-31' }).spending).toBe(
      100
    )
    expect(run(rows, { from: '2027-01-01', to: '2027-01-31' }).spending).toBe(0)

    // An explicitly chosen main transaction moves the whole group.
    const chosen = rows.map((r) => ({
      ...r,
      group: group('nye', 'food', rows[2].id),
    }))
    expect(run(chosen, { from: '2027-01-01', to: '2027-01-31' }).spending).toBe(
      100
    )
  })

  it('filters by a category and its subcategories', () => {
    const summary = run(
      [
        row({ amount: -30, categoryId: 'restaurants' }),
        row({ amount: -5, categoryId: 'food' }),
        row({ amount: -70, categoryId: 'shopping' }),
        row({ amount: -1 }), // unreviewed: dropped by a category filter
      ],
      { categoryId: 'food' }
    )
    expect(summary).toMatchObject({ spending: 35, unreviewed: { count: 0 } })
  })

  it('sums in cents (no floating point drift)', () => {
    const summary = run(
      Array.from({ length: 10 }, () =>
        row({ amount: -0.1, categoryId: 'food' })
      )
    )
    expect(summary.spending).toBe(1)
  })

  it('buckets by day, ISO week (Monday), month and year', () => {
    expect(bucketOf('2026-11-08', 'day')).toBe('2026-11-08')
    expect(bucketOf('2026-11-08', 'week')).toBe('2026-11-02') // Sunday -> Monday before
    expect(bucketOf('2026-11-09', 'week')).toBe('2026-11-09') // Monday
    expect(bucketOf('2026-11-08', 'month')).toBe('2026-11-01')
    expect(bucketOf('2026-12-31', 'year')).toBe('2026-01-01')
    expect(bucketOf('2027-01-01', 'year')).toBe('2027-01-01')

    const points = timeseries(
      buildUnits([
        row({ amount: -10, date: '2026-10-05', categoryId: 'food' }),
        row({ amount: 100, date: '2026-11-05', categoryId: 'salary' }),
        row({ amount: -4, date: '2026-11-06' }),
      ]),
      tree,
      'month'
    )
    expect(points).toEqual([
      {
        date: '2026-10-01',
        income: 0,
        spending: 10,
        net: -10,
        unreviewedCount: 0,
      },
      {
        date: '2026-11-01',
        income: 100,
        spending: 0,
        net: 100,
        unreviewedCount: 1,
      },
    ])
  })

  it('yearly timeseries: one point per year with data, oldest first', () => {
    const points = timeseries(
      buildUnits([
        row({ amount: 100, date: '2027-03-01', categoryId: 'salary' }),
        row({ amount: -10, date: '2025-12-31', categoryId: 'food' }),
        row({ amount: -5, date: '2025-01-01', categoryId: 'food' }),
        row({ amount: -1, date: '2027-12-31' }),
      ]),
      tree,
      'year'
    )
    expect(points).toEqual([
      {
        date: '2025-01-01',
        income: 0,
        spending: 15,
        net: -15,
        unreviewedCount: 0,
      },
      {
        date: '2027-01-01',
        income: 100,
        spending: 0,
        net: 100,
        unreviewedCount: 1,
      },
    ])
  })
})

describe('tax entries change what a transaction counts as', () => {
  const tree = new CategoryTree([
    { id: 'income', parentId: null, kind: 'income' },
    { id: 'work', parentId: 'income', kind: null },
    { id: 'taxes', parentId: null, kind: 'expense' },
    { id: 'autonomo', parentId: 'taxes', kind: null },
    { id: 'shopping', parentId: null, kind: 'expense' },
    { id: 'transfers', parentId: null, kind: 'excluded' },
  ])
  const ids = ['income', 'work', 'taxes', 'autonomo', 'shopping', 'transfers']
  const noTax = {
    vatCollected: 0,
    irpfWithheld: 0,
    irpfSetAside: 0,
    vatDeductible: 0,
    irpfDeduction: 0,
    taxPaid: false,
  }
  let seq = 0
  const row = (overrides: Partial<AnalyticsRow>): AnalyticsRow => ({
    id: `r${++seq}`,
    amount: -10,
    currency: 'EUR',
    date: '2026-11-07',
    categoryId: null,
    missing: false,
    tax: null,
    group: null,
    ...overrides,
  })
  const run = (rows: AnalyticsRow[]) =>
    summarize(buildUnits(rows, 'taxes'), tree, ids)
  const own = (summary: ReturnType<typeof run>, id: string) =>
    summary.byCategory.find((c) => c.categoryId === id)!.own

  it('an invoice counts what was earned, and its IRPF as Taxes', () => {
    const summary = run([
      row({
        amount: 3180,
        categoryId: 'work',
        tax: {
          ...noTax,
          vatCollected: 630,
          irpfWithheld: 450,
          irpfSetAside: 450,
        },
      }),
    ])
    expect(summary).toMatchObject({ income: 3000, spending: 900, net: 2100 })
    expect(own(summary, 'taxes').spending).toBe(900)
  })

  it('a tax payment out of a reserve counts nothing', () => {
    const summary = run([
      row({
        amount: -1200,
        categoryId: 'taxes',
        tax: { ...noTax, taxPaid: true },
      }),
    ])
    expect(summary).toMatchObject({ income: 0, spending: 0 })
  })

  it('a business expense counts without its VAT; its IRPF relief reduces Taxes', () => {
    const summary = run([
      row({
        amount: -42,
        categoryId: 'shopping',
        tax: { ...noTax, vatDeductible: 7.29, irpfDeduction: 10.41 },
      }),
    ])
    expect(own(summary, 'shopping').spending).toBe(34.71)
    expect(own(summary, 'taxes').spending).toBe(-10.41)
    expect(summary.spending).toBe(24.3)
  })

  it('Autónomo (no entries) is plain Taxes spending', () => {
    const summary = run([row({ amount: -300, categoryId: 'autonomo' })])
    expect(own(summary, 'autonomo').spending).toBe(300)
    expect(summary.spending).toBe(300)
  })

  it('a group applies the rule per member, then sums; its Taxes go on the group date', () => {
    const g = { id: 'g', categoryId: 'work', anchorTransactionId: null }
    const units = buildUnits(
      [
        row({
          amount: 3180,
          date: '2026-11-07',
          group: g,
          tax: {
            ...noTax,
            vatCollected: 630,
            irpfWithheld: 450,
            irpfSetAside: 450,
          },
        }),
        row({ amount: -180, date: '2026-11-08', group: g }), // a refund to the client
      ],
      'taxes'
    )
    expect(units).toEqual([
      expect.objectContaining({ id: 'g', kind: 'group', total: 2820 }),
      expect.objectContaining({
        id: 'g:taxes',
        kind: 'taxes',
        categoryId: 'taxes',
        date: '2026-11-07',
        total: -900,
      }),
    ])
  })
})
