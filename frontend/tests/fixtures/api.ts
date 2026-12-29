// API responses for tests, in the shapes the API sends. Independent of the `*.mock.ts` data used
// by `npm run dev:mock`, so a mock change can't hide a contract change.

export const accounts = [
  { id: 'a-wants', name: 'Cuenta Smart', institution: 'Santander', role: 'wants', balance: 883.76, currency: 'EUR', available: null },
  { id: 'a-treasury', name: 'Cuenta Expansión', institution: 'Sabadell', role: 'treasury', balance: 15400, currency: 'EUR', available: 10305.66 },
  { id: 'a-needs', name: 'Cuenta Online', institution: 'BBVA', role: 'needs', balance: 1005.84, currency: 'EUR', available: null },
]

const root = (systemKey: string, name: string, kind: string) => ({ id: `c-${systemKey}`, name, parentId: null, kind, isSystem: true, systemKey })

const child = (id: string, name: string, parentKey: string, kind: string) =>
  ({ id, name, parentId: `c-${parentKey}`, kind, isSystem: false, systemKey: null })

export const categories = [
  root('food_dining', 'Food & Dining', 'expense'),
  root('transportation', 'Transportation', 'expense'),
  root('housing', 'Housing', 'expense'),
  root('utilities', 'Utilities & Services', 'expense'),
  root('government_legal', 'Government & Legal', 'expense'),
  root('income', 'Income', 'income'),
  root('savings_investments', 'Savings & Investments', 'excluded'),
  root('transfers', 'Transfers', 'excluded'),
  child('c-groceries', 'Groceries', 'food_dining', 'expense'),
  child('c-fines', 'Fines', 'government_legal', 'expense'),
  child('c-lending', 'Lending', 'transfers', 'excluded'),
]

const flows = (income: number, spending: number) => ({ income, spending })

export const summary = {
  income: 15000,
  spending: 1638.52,
  net: 13361.48,
  excluded: { count: 2, total: 0 },
  unreviewed: { count: 10, total: -812.4 },
  byCategory: [
    { categoryId: 'c-food_dining', own: flows(0, 314.11), total: flows(0, 514.11) },
    { categoryId: 'c-groceries', own: flows(0, 200), total: flows(0, 200) },
    { categoryId: 'c-transportation', own: flows(0, 72.28), total: flows(0, 72.28) },
    { categoryId: 'c-housing', own: flows(0, 0), total: flows(0, 0) },
    { categoryId: 'c-income', own: flows(15000, 0), total: flows(15000, 0) },
    { categoryId: 'c-transfers', own: flows(0, 0), total: flows(0, 0) },
  ],
}

export const monthlyTimeseries = [
  { date: '2025-12-01', income: 120, spending: 1440, net: -1320, unreviewedCount: 0 },
  { date: '2026-11-01', income: 1760, spending: 1560, net: 200, unreviewedCount: 0 },
  { date: '2026-12-01', income: 15000, spending: 1638.52, net: 13361.48, unreviewedCount: 10 },
]

export const yearlyTimeseries = [
  { date: '2025-01-01', income: 120, spending: 1440, net: -1320, unreviewedCount: 0 },
  { date: '2026-01-01', income: 61640, spending: 48838.52, net: 12801.48, unreviewedCount: 10 },
]
