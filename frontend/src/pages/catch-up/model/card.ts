import { categoryUnder, findCategory, type Category } from '@entities/category'
import { DEFAULT_RATES, invoiceBreakdown, type BusinessExpense, type InvoiceBreakdown, type Rates } from '@entities/treasury'
import { parseMoney } from '@shared/lib/parse-money'
import type { CatchUpItem, PaybackCandidate, Proposal, ResolveBody } from './catch-up.schema'
import { selectableFor, type Choice } from './category-options'

// A card's rules: its title, what it proposes, what swipe right does. Pure, so they're tested
// without rendering.

/** What the user has done on a card so far. Kept per item for the session. */
export type Draft = {
  /** The title as typed; `undefined` until edited. */
  name?: string
  /** Selected in the tree, or Payback or refund (then the expense picker shows). */
  choice?: Choice
  /** Payback: the expense picked. */
  payback?: PaybackCandidate | null
  paybackQuery?: string
  /** "Change": the tree even though there's a sure proposal. */
  changing?: boolean
  /** An invoice card: VAT and IRPF set aside as typed (`Change`). */
  invoice?: { open?: boolean; vat?: string; irpfSetAside?: string }
  /** A payment out of Treasury: what it was. */
  payment?: Payment
  /** Other money out: "Business expense". */
  business?: { open?: boolean } & Partial<BusinessExpense>
}

export type Payment = 'vat' | 'irpf' | 'autonomo' | 'transfer'

/**
 * Money into Treasury is an invoice; money out of it is a tax, Autónomo or a transfer (whatever the
 * model proposed). Anything else is a standard card.
 */
export type CardKind = 'invoice' | 'payment' | 'standard'

export const cardKind = (item: CatchUpItem): CardKind =>
  item.account.role === 'treasury' ? (item.amount > 0 ? 'invoice' : 'payment') : 'standard'

const systemCategory = (categories: readonly Category[], systemKey: string) => categories.find((category) => category.systemKey === systemKey)

/** An invoice card's numbers, with what was typed over them; `valid: false` while a field isn't a number ≥ 0. */
export function invoiceOf(item: CatchUpItem, draft: Draft, rates: Rates = DEFAULT_RATES): { breakdown: InvoiceBreakdown; valid: boolean } {
  const typed = (text: string | undefined) => (text === undefined ? undefined : parseMoney(text))
  const vat = typed(draft.invoice?.vat)
  const irpfSetAside = typed(draft.invoice?.irpfSetAside)
  const ok = (value: number | undefined) => value === undefined || (Number.isFinite(value) && value >= 0)
  const valid = ok(vat) && ok(irpfSetAside)
  return { breakdown: invoiceBreakdown(item.amount, rates, valid ? { vat, irpfSetAside } : {}), valid }
}

/** Standard money out marked as a business expense (with at least one box ticked); else `null`. */
export function businessOf(item: CatchUpItem, draft: Draft): BusinessExpense | null {
  const business = draft.business
  if (cardKind(item) !== 'standard' || isInflow(item) || !business?.open) return null
  const flags = { includesVat: !!business.includesVat, deductible: !!business.deductible }
  return flags.includesVat || flags.deductible ? flags : null
}

export const isInflow = (item: CatchUpItem) => item.amount > 0

/** The card's title: what the user typed, else the name they gave it before, else the model's. */
export const titleOf = (item: CatchUpItem, draft: Draft) => draft.name ?? item.name ?? item.proposal?.name ?? ''

export type ProposedCategory = Pick<Proposal, 'confidence' | 'reasoning'> & { category: Category; under: string }

/** The proposal's category, if it exists and suits the money's direction (no Income on money out). */
export function proposedCategory(item: CatchUpItem, categories: readonly Category[]): ProposedCategory | null {
  const proposal = item.proposal
  const category = findCategory(categories, proposal?.categoryId)
  if (!proposal || !category || !selectableFor(isInflow(item))(category)) return null
  return { category, under: categoryUnder(categories, category), confidence: proposal.confidence, reasoning: proposal.reasoning }
}

/** A proposal one gesture can accept: a category, with high or medium confidence. */
export function isSure(item: CatchUpItem, categories: readonly Category[]): boolean {
  const proposed = proposedCategory(item, categories)
  return !!proposed && proposed.confidence !== 'low'
}

/** The tree shows when there's no sure proposal, or the user asked to change it. */
export const isPicking = (item: CatchUpItem, draft: Draft, categories: readonly Category[]) =>
  draft.choice?.kind !== 'payback' && (!!draft.changing || !isSure(item, categories))

/** What Confirm sends for `draft`; `null` until there's a category or a picked expense. */
export function resolveBody(item: CatchUpItem, draft: Draft, rates: Rates = DEFAULT_RATES): ResolveBody | null {
  const name = titleOf(item, draft).trim() || null
  const kind = cardKind(item)
  const taxes = {
    invoice: kind === 'invoice' ? (({ vat, irpfWithheld, irpfSetAside }) => ({ vat, irpfWithheld, irpfSetAside }))(invoiceOf(item, draft, rates).breakdown) : null,
    taxPayment: kind === 'payment' && (draft.payment === 'vat' || draft.payment === 'irpf') ? draft.payment : null,
    business: businessOf(item, draft),
  }
  if (draft.choice?.kind === 'payback') return draft.payback ? { name, categoryId: null, paybackOf: draft.payback.transactionId, ...taxes, business: null } : null
  return draft.choice ? { name, categoryId: draft.choice.categoryId, paybackOf: null, ...taxes } : null
}

/** What swipe right, → / Enter and the primary button do: file `draft`, or (`null`) say what's missing. */
export function primaryAction(item: CatchUpItem, draft: Draft, categories: readonly Category[], rates: Rates = DEFAULT_RATES): { label: string; draft: Draft | null } {
  const kind = cardKind(item)
  if (kind === 'invoice') {
    const income = systemCategory(categories, 'income')
    if (!income) return { label: 'Confirm', draft: null }
    if (!invoiceOf(item, draft, rates).valid) return { label: 'Check the amounts', draft: null }
    return { label: 'Confirm', draft: { ...draft, choice: { kind: 'category', categoryId: income.id } } }
  }
  if (kind === 'payment') {
    const category = systemCategory(categories, draft.payment === 'transfer' ? 'transfers' : 'taxes')
    if (!draft.payment || !category) return { label: 'Pick one', draft: null }
    return { label: 'Confirm', draft: { ...draft, choice: { kind: 'category', categoryId: category.id } } }
  }
  if (draft.choice?.kind === 'payback') return draft.payback ? { label: 'Confirm', draft } : { label: 'Pick an expense', draft: null }
  if (draft.choice) return { label: 'Confirm', draft }
  const proposed = proposedCategory(item, categories)
  if (isPicking(item, draft, categories) || !proposed) return { label: 'Pick a category', draft: null }
  return { label: 'Confirm', draft: { ...draft, choice: { kind: 'category', categoryId: proposed.category.id } } }
}

/** Back from the expense picker: the card as it was. */
export const backToFront = (draft: Draft): Draft => ({ ...draft, choice: undefined, payback: null })
