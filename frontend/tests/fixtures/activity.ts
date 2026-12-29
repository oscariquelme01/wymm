// `GET /activity` for tests, in the API's shape. Independent of the `*.mock.ts` data behind
// `npm run dev:mock`.

const wants = { id: 'a-wants', institution: 'Santander', role: 'wants' }
const treasury = { id: 'a-treasury', institution: 'Sabadell', role: 'treasury' }
const needs = { id: 'a-needs', institution: 'BBVA', role: 'needs' }

const transaction = (id: string, date: string, amount: number, description: string, account: object, categoryId: string | null, name: string | null = null) =>
  ({ id, kind: 'transaction', date, amount, description, name, categoryId, account, members: [], tax: null as object | null })
const member = (id: string, date: string, amount: number, description: string, account: object, name: string | null = null) =>
  ({ id, date, amount, description, name, account })

/** December 2026, newest first. */
export const decemberActivity = [
  transaction('t-coffee', '2026-12-20', -4.5, 'PAGO MOVIL EN CAFE CENTRAL, MADRID ES', wants, 'c-food_dining', 'Café Central'),
  transaction('t-hetzner', '2026-12-15', -42, 'RECIBO HETZNER ONLINE GMBH REF 88120', treasury, null),
  {
    id: 'g-nap', kind: 'group', date: '2026-12-06', amount: -13.1, description: 'PAGO MOVIL EN NAP - NEAPOLITA, MADRID ES', name: null,
    categoryId: 'c-food_dining', account: wants, tax: null,
    members: [
      member('t-nap', '2026-12-06', -39.3, 'PAGO MOVIL EN NAP - NEAPOLITA, MADRID ES', wants, 'NAP Neapolita'),
      member('t-bizum-ruiz', '2026-12-06', 13.1, 'BIZUM DE M. RUIZ CONCEPTO: Pizza', wants, 'Bizum received'),
      member('t-bizum-sanz', '2026-12-07', 13.1, 'BIZUM DE P. SANZ CONCEPTO: Pizza', wants),
    ],
  },
  {
    ...transaction('t-invoice', '2026-12-04', 15000, 'TRANSFERENCIA RECIBIDA // FRA 2026-013', treasury, 'c-income', 'Client invoice'),
    tax: { invoice: { vat: 2971.7, irpfWithheld: 2122.64, irpfSetAside: 2122.64 }, taxPayment: null, business: null },
  },
  {
    id: 'g-salary', kind: 'group', date: '2026-12-01', amount: 0, description: 'TRANSFERENCIA EMITIDA // SALARIO NEEDS', name: 'Transfer to Needs',
    categoryId: 'c-transfers', account: treasury, tax: null,
    members: [
      member('t-salary-out', '2026-12-01', -1200, 'TRANSFERENCIA EMITIDA // SALARIO NEEDS', treasury),
      member('t-salary-in', '2026-12-01', 1200, 'TRANSFERENCIA RECIBIDA // SALARIO NEEDS', needs),
    ],
  },
]

export const salaryLegs = [
  transaction('t-salary-out', '2026-12-01', -1200, 'TRANSFERENCIA EMITIDA // SALARIO NEEDS', treasury, 'c-transfers'),
  transaction('t-salary-in', '2026-12-01', 1200, 'TRANSFERENCIA RECIBIDA // SALARIO NEEDS', needs, 'c-transfers'),
]

type Item = { id: string; date: string; amount: number; categoryId: string | null; members: { id: string }[] }

/** `GET /activity` as the API answers it, over `items`. */
export function answerActivity(items: readonly Item[], params: URLSearchParams): Item[] {
  const from = params.get('from')
  const to = params.get('to')
  const type = params.get('type')
  const min = params.get('minAmount')
  const max = params.get('maxAmount')
  return items.filter((item) =>
    (!from || item.date >= from) && (!to || item.date <= to)
    && (!type || (type === 'in' ? item.amount > 0 : item.amount < 0))
    && (min === null || Math.abs(item.amount) >= Number(min)) && (max === null || Math.abs(item.amount) <= Number(max))
    && (params.get('unreviewed') !== 'true' || item.categoryId === null))
}
