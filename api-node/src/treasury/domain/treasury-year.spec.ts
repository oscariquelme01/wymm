import { CategoryTree } from 'src/categories/domain/category-tree'
import { Unit } from 'src/analytics/domain/units'
import { monthsUpTo, treasuryYear, YearEntry } from './treasury-year'

describe('treasuryYear', () => {
  const tree = new CategoryTree([
    { id: 'taxes', parentId: null, kind: 'expense' },
    { id: 'autonomo', parentId: 'taxes', kind: null },
    { id: 'shopping', parentId: null, kind: 'expense' },
  ])
  const entry = (
    type: YearEntry['type'],
    amount: number,
    date: string,
    transactionId: string | null = 't',
    transactionAmount: number | null = null
  ): YearEntry => ({ type, amount, date, transactionId, transactionAmount })
  const unit = (overrides: Partial<Unit>): Unit => ({
    id: 'u',
    kind: 'transaction',
    date: '2026-03-01',
    categoryId: 'autonomo',
    total: -300,
    currencies: ['EUR'],
    transactionIds: ['u'],
    ...overrides,
  })

  it('adds up invoices, relief, payments and Autónomo per month', () => {
    const year = treasuryYear({
      entries: [
        entry('vat_collected', 630, '2026-02-10', 'invoice', 3180),
        entry('irpf_withheld', 450, '2026-02-10', 'invoice', 3180),
        entry('irpf_set_aside', 450, '2026-02-10', 'invoice', 3180),
        entry('vat_deductible', -7.29, '2026-03-05', 'hetzner', -42),
        entry('irpf_deduction', -10.41, '2026-03-05', 'hetzner', -42),
        entry('vat_paid', -630, '2026-04-20', 'payment', -630),
        entry('adjustment', 50, '2026-04-21', null), // reserves only
      ],
      units: [
        unit({}), // Autónomo
        unit({ id: 'x:taxes', kind: 'taxes', categoryId: 'taxes' }), // an invoice's IRPF: not Autónomo
        unit({ id: 'p', categoryId: 'taxes', total: 0 }), // a tax payment counts nothing
        unit({ id: 's', categoryId: 'shopping' }), // not Taxes
      ],
      tree,
      taxesCategoryId: 'taxes',
      lastMonth: '2026-04',
    })
    expect(year).toEqual({
      earned: 3000,
      irpfWithheld: 450,
      irpfSetAside: 450,
      irpfDeductions: 10.41,
      autonomo: 300,
      vatCollected: 630,
      vatPaid: 630,
      vatDeductible: 7.29,
      months: [
        { month: '2026-01', earned: 0, irpf: 0, autonomo: 0 },
        { month: '2026-02', earned: 3000, irpf: 900, autonomo: 0 },
        { month: '2026-03', earned: 0, irpf: -10.41, autonomo: 300 },
        { month: '2026-04', earned: 0, irpf: 0, autonomo: 0 },
      ],
    })
  })

  it('an empty year has zeros, January to the current month', () => {
    const year = treasuryYear({
      entries: [],
      units: [],
      tree,
      taxesCategoryId: 'taxes',
      lastMonth: '2026-02',
    })
    expect(year).toMatchObject({ earned: 0, vatPaid: 0, irpfDeductions: 0 })
    expect(year.months.map((m) => m.month)).toEqual(['2026-01', '2026-02'])
    expect(monthsUpTo('2026-12')).toHaveLength(12)
  })
})
