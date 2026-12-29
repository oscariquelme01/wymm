// In-memory transactions and groups behind the Activity mocks (`npm run dev:mock`), so renames,
// category changes and unlinking survive moving between pages until the page reloads. This month
// follows the design's December (the unreviewed ones are Catch up's mock queue, same ids, so
// "Add category" opens the same card); a few in the month before.

import { categoriesMock, findCategory } from '@entities/category'
import { mockFileTax, mockTaxOf } from '@entities/treasury'
import { HttpError } from '@shared/api'
import type { ActivityItem, GroupPatch, TransactionPatch } from '../model/activity.schema'
import type { ActivityQuery } from '../model/filters'

const pad = (value: number) => String(value).padStart(2, '0')
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

// As in Catch up's mock: before the 22nd, everything moves back so nothing is in the future.
const LATEST_DAY = 22

function designDate(day: number, monthOffset = 0, today = new Date()): string {
  const shift = today.getDate() >= LATEST_DAY ? 0 : today.getDate() - LATEST_DAY
  return iso(new Date(today.getFullYear(), today.getMonth() + monthOffset, day + shift))
}

const treasury = { id: 'acc-treasury', institution: 'Sabadell', role: 'treasury' } as const
const needs = { id: 'acc-needs', institution: 'BBVA', role: 'needs' } as const
const wants = { id: 'acc-wants', institution: 'Santander', role: 'wants' } as const

type Transaction = Omit<ActivityItem, 'kind' | 'members' | 'tax'> & { groupId: string | null }
type Group = { id: string; name: string | null; categoryId: string | null; mainId: string }

const tx = (id: string, date: string, amount: number, description: string, account: Transaction['account'], categoryId: string | null, name: string | null = null, groupId: string | null = null): Transaction =>
  ({ id, date, amount, description, account, categoryId, name, groupId })

function seed(): { transactions: Transaction[]; groups: Group[] } {
  const d = (day: number) => designDate(day)
  const prev = (day: number) => designDate(day, -1)
  return {
    transactions: [
      // Not reviewed yet: Catch up's queue.
      tx('tx-mercadona', d(2), -62.8, 'PAGO CON TARJETA // MERCADONA COSLADA ES', needs, null),
      tx('tx-glovo', d(5), -22.35, 'COMPRA GLOVO MTFTV8DV, glovoapp.com', wants, null),
      tx('tx-bizum-garcia', d(7), 13.1, 'BIZUM DE J. GARCIA CONCEPTO: Sin concepto', wants, null),
      tx('tx-renfe', d(8), -18.4, 'RENFE VIAJEROS MADRID ES, TARJ. *7908', needs, null),
      tx('tx-farmacia', d(9), -14.6, 'PAGO MOVIL EN FARMACIA LDO. RUIZ, COSLADA ES', needs, null),
      tx('tx-ikea', d(9), -189, 'PAGO CON TARJETA // IKEA ALCORCON', needs, null, null, 'grp-ikea'),
      tx('tx-ikea-return', d(12), 39, 'DEVOLUCION // IKEA ALCORCON', needs, null, null, 'grp-ikea'),
      tx('tx-corte-ingles', d(11), -86.9, 'EL CORTE INGLES CASTELLANA MADRID ES', wants, null),
      tx('tx-amazon', d(12), -34.99, 'COMPRA AMAZON* 2K4LM90X1, AMAZON.ES', wants, null),
      tx('tx-bizum-martin', d(14), 20, 'BIZUM DE L. MARTIN CONCEPTO: Cena', wants, null),
      tx('tx-hetzner', d(15), -42, 'RECIBO HETZNER ONLINE GMBH REF 88120', needs, null),
      tx('tx-aeat', d(18), -1260, 'PAGO IMPUESTOS AEAT NRC 30324417', treasury, null),
      tx('tx-tgss-dec', d(19), -330.75, 'RECIBO TGSS. COTIZACION 012 R.E.AUTONOMOS', treasury, null),
      tx('tx-invoice', d(22), 3180, 'TRANSFERENCIA RECIBIDA // FRA 2026-014', treasury, null),
      // Reviewed.
      tx('tx-take-a-break', d(22), -6.8, 'PAGO MOVIL EN 930 TAKE A BREA, MADRID ES', wants, 'cat-food_dining', '930 Take a Break'),
      tx('tx-super', d(22), -62.8, 'PAGO CON TARJETA // SUPER NICOLAS SANCHEZ FUENLABRADA ES', needs, 'cat-food_dining', 'Super Nicolás Sánchez'),
      tx('tx-direct-debit', d(21), -284.76, 'ADEUDO DE ENTIDAD FINANCIERA // PAGO DE ADEUDO DIRECTO', needs, 'cat-utilities', 'Direct debit'),
      tx('tx-spotify', d(20), -10.99, 'COMPRA SPOTIFY P2B7C1, STOCKHOLM', wants, 'cat-entertainment', 'Spotify'),
      tx('tx-doner', d(18), -9.5, 'PAGO MOVIL EN THE BEST DONER, COSLADA ES', wants, 'cat-food_dining', 'The Best Doner'),
      tx('tx-amazon-prime', d(12), -2.49, 'COMPRA Amazon Prime*422UX9ZH5, LUXEMBOURG', wants, 'cat-entertainment', 'Amazon Prime'),
      tx('tx-ozumo', d(11), -24.95, 'PAGO MOVIL EN OZUMO, COSLADA ES', wants, 'cat-food_dining', 'Ozumo'),
      tx('tx-market', d(9), -1.99, 'PAGO CON TARJETA // MARKET COSLADA COSLADA ES', needs, 'cat-food_dining', 'Market Coslada'),
      tx('tx-polleria', d(9), -3.43, 'PAGO CON TARJETA // POLLERIA GOYO COSLADA ES', needs, 'cat-food_dining', 'Pollería Goyo'),
      tx('tx-nap', d(6), -39.3, 'PAGO MOVIL EN NAP - NEAPOLITA, MADRID ES', wants, 'cat-food_dining', 'NAP Neapolita', 'grp-nap'),
      tx('tx-nap-bizum', d(6), 13.1, 'BIZUM DE M. RUIZ CONCEPTO: Pizza', wants, null, 'Bizum received', 'grp-nap'),
      tx('tx-client-invoice', d(4), 15000, 'TRANSFERENCIA RECIBIDA // FRA 2026-013', treasury, 'cat-income', 'Client invoice'),
      tx('tx-jesus', d(3), -13, 'BIZUM A FAVOR DE JESUS CONCEPTO: Sin concepto', wants, 'cat-entertainment', 'Bizum to Jesús'),
      tx('tx-salary-out', d(1), -1200, 'TRANSFERENCIA EMITIDA // SALARIO NEEDS', treasury, 'cat-transfers', null, 'grp-salary'),
      tx('tx-salary-in', d(1), 1200, 'TRANSFERENCIA RECIBIDA // SALARIO NEEDS', needs, 'cat-transfers', null, 'grp-salary'),
      // The month before.
      tx('tx-prev-invoice', prev(4), 3180, 'TRANSFERENCIA RECIBIDA // FRA 2026-012', treasury, 'cat-income', 'Client invoice'),
      tx('tx-prev-mercadona', prev(9), -55.1, 'PAGO CON TARJETA // MERCADONA COSLADA ES', needs, 'cat-food_dining', 'Mercadona'),
      tx('tx-prev-tgss', prev(1), -330.75, 'RECIBO TGSS. COTIZACION 011 R.E.AUTONOMOS', treasury, 'cat-taxes', 'Social security'),
      tx('tx-prev-coworking', prev(5), -242, 'PAGO COWORKING IMPACT HUB MADRID', needs, 'cat-utilities', 'Coworking'),
      tx('tx-prev-hetzner', prev(15), -42, 'RECIBO HETZNER ONLINE GMBH REF 87311', needs, 'cat-utilities', 'Hetzner'),
      tx('tx-prev-renfe', prev(17), -18.4, 'RENFE VIAJEROS MADRID ES, TARJ. *7908', needs, 'cat-transportation', 'Renfe'),
      tx('tx-prev-netflix', prev(20), -12.99, 'COMPRA NETFLIX.COM, AMSTERDAM', wants, null),
    ],
    groups: [
      { id: 'grp-ikea', name: null, categoryId: null, mainId: 'tx-ikea' },
      { id: 'grp-nap', name: null, categoryId: 'cat-food_dining', mainId: 'tx-nap' },
      { id: 'grp-salary', name: 'Transfer to Needs', categoryId: 'cat-transfers', mainId: 'tx-salary-out' },
    ],
  }
}

// Built on first use: top-level calls would keep this module (and its data) in production bundles.
let state: ReturnType<typeof seed> | undefined
const mockState = () => (state ??= seed())

const round2 = (value: number) => Math.round(value * 100) / 100

function groupItem(group: Group, members: Transaction[]): ActivityItem {
  const main = members.find((member) => member.id === group.mainId) ?? members[0]!
  return {
    id: group.id,
    kind: 'group',
    date: main.date,
    amount: round2(members.reduce((sum, member) => sum + member.amount, 0)),
    description: main.description,
    name: group.name,
    categoryId: group.categoryId,
    account: main.account,
    tax: null,
    members: [...members]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ id, date, amount, description, name, account }) => ({ id, date, amount, description, name, account })),
  }
}

function allItems(): ActivityItem[] {
  const { transactions, groups } = mockState()
  const items: ActivityItem[] = transactions
    .filter((transaction) => transaction.groupId === null)
    .map(({ id, date, amount, description, name, categoryId, account }) =>
      ({ id, kind: 'transaction' as const, date, amount, description, name, categoryId, account, members: [], tax: mockTaxOf(id) }))
  for (const group of groups) items.push(groupItem(group, transactions.filter((transaction) => transaction.groupId === group.id)))
  return items
}

/** `GET /activity`: newest first, one row per group (on its main transaction's date). */
export function mockActivity(query: ActivityQuery): ActivityItem[] {
  return allItems()
    .filter((item) => (!query.from || item.date >= query.from) && (!query.to || item.date <= query.to))
    .filter((item) => !query.type || (query.type === 'in' ? item.amount > 0 : item.amount < 0))
    .filter((item) => (query.minAmount === undefined || Math.abs(item.amount) >= query.minAmount) && (query.maxAmount === undefined || Math.abs(item.amount) <= query.maxAmount))
    .filter((item) => !query.unreviewed || item.categoryId === null)
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** `GET /activity/:id`: a transaction, or a group (also when asked for one of its transactions). */
export function mockActivityItem(id: string): ActivityItem {
  const groupId = mockState().transactions.find((transaction) => transaction.id === id)?.groupId ?? id
  const item = allItems().find((entry) => entry.id === id || entry.id === groupId)
  if (!item) throw new HttpError(404, 'That transaction can’t be found.')
  return item
}

function checkCategory(categoryId: string | null | undefined) {
  if (categoryId && !findCategory(categoriesMock(), categoryId)) throw new HttpError(400, 'That category doesn’t exist any more.')
}

export function mockPatchTransaction(id: string, patch: TransactionPatch): void {
  const transaction = mockState().transactions.find((entry) => entry.id === id)
  if (!transaction) throw new HttpError(404, 'That transaction can’t be found.')
  checkCategory(patch.categoryId)
  if (patch.name !== undefined) transaction.name = patch.name
  if (patch.categoryId !== undefined) transaction.categoryId = patch.categoryId
  if (patch.invoice !== undefined || patch.taxPayment !== undefined || patch.business !== undefined) {
    const before = mockTaxOf(id) ?? { invoice: null, taxPayment: null, business: null }
    mockFileTax(
      { id, date: transaction.date, amount: transaction.amount, label: transaction.name ?? transaction.description },
      {
        invoice: patch.invoice !== undefined ? patch.invoice : before.invoice,
        taxPayment: patch.taxPayment !== undefined ? patch.taxPayment : before.taxPayment,
        business: patch.business !== undefined ? patch.business : before.business,
      },
    )
  }
}

export function mockPatchGroup(id: string, patch: GroupPatch): void {
  const { transactions, groups } = mockState()
  const group = groups.find((entry) => entry.id === id)
  if (!group) throw new HttpError(404, 'That group can’t be found.')
  checkCategory(patch.categoryId)
  const members = transactions.filter((transaction) => transaction.groupId === id)
  const removing = patch.removeTransactionIds ?? []
  if (removing.some((removed) => !members.some((member) => member.id === removed))) throw new HttpError(400, 'That transaction isn’t in this group.')
  if (members.length - removing.length < 2) throw new HttpError(400, 'A group needs at least two transactions. Delete the group instead.')

  if (patch.name !== undefined) group.name = patch.name
  if (patch.categoryId !== undefined) group.categoryId = patch.categoryId
  for (const member of members) if (removing.includes(member.id)) member.groupId = null
  if (removing.includes(group.mainId)) group.mainId = members.find((member) => !removing.includes(member.id))!.id
}

/** Dissolves the group: its transactions are rows of their own again, with their own categories. */
export function mockDeleteGroup(id: string): void {
  const state = mockState()
  if (!state.groups.some((group) => group.id === id)) throw new HttpError(404, 'That group can’t be found.')
  state.groups = state.groups.filter((group) => group.id !== id)
  for (const transaction of state.transactions) if (transaction.groupId === id) transaction.groupId = null
}
