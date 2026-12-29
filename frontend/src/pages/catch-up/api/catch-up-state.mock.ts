// In-memory state behind the catch-up mocks (`npm run dev:mock`): the queue and the expenses an
// inflow can pay back. Module-level, so confirming, undoing and Later survive moving between pages
// until the page reloads. Dates follow the calendar: the design's December days in this month.

import { categoriesMock, findCategory } from '@entities/category'
import { mockFileTax, mockUnfileTax } from '@entities/treasury'
import { HttpError } from '@shared/api'
import type { CatchUpItem, PaybackCandidate, ResolveBody } from '../model/catch-up.schema'

const pad = (value: number) => String(value).padStart(2, '0')
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

// The design's latest day is the 22nd. Before then in the month, everything moves back so the
// spacing between days stays and nothing is in the future.
const LATEST_DAY = 22

/** The design's `day` of this month, as `YYYY-MM-DD`. */
function designDate(day: number, today = new Date()): string {
  const shift = today.getDate() >= LATEST_DAY ? 0 : today.getDate() - LATEST_DAY
  return iso(new Date(today.getFullYear(), today.getMonth(), day + shift))
}

const treasury = { id: 'acc-treasury', institution: 'Sabadell', role: 'treasury' } as const
const needs = { id: 'acc-needs', institution: 'BBVA', role: 'needs' } as const
const wants = { id: 'acc-wants', institution: 'Santander', role: 'wants' } as const

type Seed = Omit<CatchUpItem, 'kind' | 'members' | 'name' | 'proposal'> & Partial<Pick<CatchUpItem, 'kind' | 'members' | 'proposal'>>
const item = (seed: Seed): CatchUpItem => ({ kind: 'transaction', members: [], name: null, proposal: null, ...seed })
const guess = (name: string | null, categoryId: string | null, confidence: 'low' | 'medium' | 'high', reasoning: string) =>
  ({ name, categoryId, confidence, reasoning })

function candidatesSeed(): PaybackCandidate[] {
  return [
    { transactionId: 'tx-nap', groupId: 'grp-nap', name: 'NAP Neapolita', date: designDate(6), amount: -26.2, paybacks: 1 },
    { transactionId: 'tx-jesus', groupId: null, name: 'Bizum to Jesús', date: designDate(3), amount: -13, paybacks: 0 },
    { transactionId: 'tx-scarf', groupId: null, name: 'Scarf', date: designDate(-1), amount: -39.95, paybacks: 0 },
    { transactionId: 'tx-doner', groupId: null, name: 'The Best Doner', date: designDate(18), amount: -9.5, paybacks: 0 },
    { transactionId: 'tx-glovo-prev', groupId: null, name: 'Glovo', date: designDate(14), amount: -22.35, paybacks: 0 },
    { transactionId: 'tx-ozumo', groupId: null, name: 'Ozumo', date: designDate(11), amount: -24.95, paybacks: 0 },
    { transactionId: 'tx-super', groupId: null, name: 'Super Nicolás Sánchez', date: designDate(22), amount: -62.8, paybacks: 0 },
  ]
}

/** Sure, likely and unsure guesses, no guess, a group, and Bizums to link as paybacks. Oldest first. One
 * guess has no name and one Bizum hasn't been analysed, so their titles start empty. */
function queueSeed(): CatchUpItem[] {
  return [
    item({ id: 'tx-mercadona', date: designDate(2), amount: -62.8, description: 'PAGO CON TARJETA // MERCADONA COSLADA ES', account: needs, proposal: guess('Mercadona', 'cat-food_dining', 'high', 'Spanish supermarket chain') }),
    item({ id: 'tx-glovo', date: designDate(5), amount: -22.35, description: 'COMPRA GLOVO MTFTV8DV, glovoapp.com', account: wants, proposal: guess('Glovo', 'cat-food_dining', 'high', 'Food delivery app') }),
    item({ id: 'tx-bizum-garcia', date: designDate(7), amount: 13.1, description: 'BIZUM DE J. GARCIA CONCEPTO: Sin concepto', account: wants, proposal: guess('Bizum from J. García', null, 'low', 'A Bizum from a person, with no concept') }),
    item({ id: 'tx-renfe', date: designDate(8), amount: -18.4, description: 'RENFE VIAJEROS MADRID ES, TARJ. *7908', account: needs, proposal: guess('Renfe', 'cat-transportation', 'high', 'Spanish national railway') }),
    item({ id: 'tx-farmacia', date: designDate(9), amount: -14.6, description: 'PAGO MOVIL EN FARMACIA LDO. RUIZ, COSLADA ES', account: needs, proposal: guess('Farmacia Ruiz', 'cat-health_fitness', 'medium', 'A pharmacy, though it could be toiletries') }),
    item({
      id: 'grp-ikea', kind: 'group', date: designDate(9), amount: -150, description: 'PAGO CON TARJETA // IKEA ALCORCON', account: needs,
      members: [
        { id: 'tx-ikea', date: designDate(9), amount: -189, description: 'PAGO CON TARJETA // IKEA ALCORCON', name: null },
        { id: 'tx-ikea-return', date: designDate(12), amount: 39, description: 'DEVOLUCION // IKEA ALCORCON', name: null },
      ],
      proposal: guess('IKEA', 'cat-housing', 'medium', 'Furniture store, with a return'),
    }),
    item({ id: 'tx-corte-ingles', date: designDate(11), amount: -86.9, description: 'EL CORTE INGLES CASTELLANA MADRID ES', account: wants, proposal: guess('El Corte Inglés', 'cat-shopping', 'low', 'Department store: could be almost anything') }),
    item({ id: 'tx-amazon', date: designDate(12), amount: -34.99, description: 'COMPRA AMAZON* 2K4LM90X1, AMAZON.ES', account: wants, proposal: guess(null, null, 'low', 'Marketplace: the description doesn’t say what was bought') }),
    item({ id: 'tx-bizum-martin', date: designDate(14), amount: 20, description: 'BIZUM DE L. MARTIN CONCEPTO: Cena', account: wants }),
    // A business expense: paid from Needs (everything leaving Treasury is a tax, Autónomo or a transfer).
    item({ id: 'tx-hetzner', date: designDate(15), amount: -42, description: 'RECIBO HETZNER ONLINE GMBH REF 88120', account: needs, proposal: guess('Hetzner', 'cat-utilities', 'high', 'Cloud hosting provider, billed monthly') }),
    item({ id: 'tx-aeat', date: designDate(18), amount: -1260, description: 'PAGO IMPUESTOS AEAT NRC 30324417', account: treasury, proposal: guess('AEAT', 'cat-taxes', 'high', 'Payment to the Spanish tax agency') }),
    item({ id: 'tx-tgss-dec', date: designDate(19), amount: -330.75, description: 'RECIBO TGSS. COTIZACION 012 R.E.AUTONOMOS', account: treasury, proposal: guess('Social security', 'cat-taxes', 'high', 'Monthly self-employed contribution') }),
    item({ id: 'tx-invoice', date: designDate(22), amount: 3180, description: 'TRANSFERENCIA RECIBIDA // FRA 2026-014', account: treasury, proposal: guess('Invoice FRA 2026-014', 'cat-income', 'high', 'Transfer quoting an invoice number') }),
  ]
}

type Resolution = { item: CatchUpItem; payback: { candidate: PaybackCandidate; before: PaybackCandidate } | null }

type MockState = {
  candidates: PaybackCandidate[]
  queue: CatchUpItem[]
  seedOrder: Map<string, number>
  resolved: Map<string, Resolution>
}

// Built on first use: top-level calls would keep this module (and its data) in production bundles.
let mockState: MockState | undefined

function state(): MockState {
  if (!mockState) {
    const queue = queueSeed()
    mockState = { candidates: candidatesSeed(), queue, seedOrder: new Map(queue.map((entry, index) => [entry.id, index])), resolved: new Map() }
  }
  return mockState
}

export function mockQueue(): CatchUpItem[] {
  return state().queue
}

/** Newest first, names filtered by `q` (case and accents ignored). */
export function mockPaybackCandidates(itemId: string, q: string, limit: number): PaybackCandidate[] {
  const { queue, candidates } = state()
  if (!queue.some((entry) => entry.id === itemId)) throw new HttpError(404, 'That’s no longer waiting for review.')
  const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  return candidates
    .filter((candidate) => fold(candidate.name).includes(fold(q.trim())))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
}

export function mockResolve(id: string, body: ResolveBody): number {
  const { queue, candidates, resolved } = state()
  const index = queue.findIndex((entry) => entry.id === id)
  const target = queue[index]
  if (!target) throw new HttpError(404, 'That’s no longer waiting for review.')
  if ((body.categoryId === null) === (body.paybackOf === null)) throw new HttpError(400, 'Choose a category or the expense it pays back.')
  if (body.categoryId !== null && !findCategory(categoriesMock(), body.categoryId)) throw new HttpError(400, 'That category doesn’t exist any more.')

  let payback: Resolution['payback'] = null
  if (body.paybackOf) {
    const candidate = candidates.find((entry) => entry.transactionId === body.paybackOf)
    if (!candidate) throw new HttpError(400, 'That expense can’t be found.')
    const before = { ...candidate }
    candidate.amount = Math.round((candidate.amount + target.amount) * 100) / 100
    candidate.paybacks += 1
    candidate.groupId ??= `grp-${candidate.transactionId}`
    payback = { candidate, before }
  }

  // What it means for the reserves (an invoice, a tax payment, a business expense, Autónomo).
  const autonomo = target.account.role === 'treasury' && target.amount < 0 && body.categoryId === 'cat-taxes' && !body.taxPayment
  if (body.invoice || body.taxPayment || body.business || autonomo) {
    mockFileTax(
      { id, date: target.date, amount: target.amount, label: body.name ?? target.description },
      { invoice: body.invoice, taxPayment: body.taxPayment, business: body.business },
      autonomo,
    )
  }

  queue.splice(index, 1)
  resolved.set(id, { item: target, payback })
  return queue.length
}

export function mockUndo(id: string): number {
  const { queue, resolved, seedOrder } = state()
  const resolution = resolved.get(id)
  if (!resolution) throw new HttpError(404, 'That isn’t reviewed, so there’s nothing to undo.')
  if (resolution.payback) Object.assign(resolution.payback.candidate, resolution.payback.before)
  mockUnfileTax(id)
  resolved.delete(id)

  // Back in its place.
  const place = (entryId: string) => seedOrder.get(entryId) ?? Number.MAX_SAFE_INTEGER
  const at = queue.findIndex((entry) => place(entry.id) > place(id))
  queue.splice(at === -1 ? queue.length : at, 0, resolution.item)
  return queue.length
}
