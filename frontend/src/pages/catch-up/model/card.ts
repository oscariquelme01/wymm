import { categoryUnder, findCategory, type Category } from '@entities/category'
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
export function resolveBody(item: CatchUpItem, draft: Draft): ResolveBody | null {
  const name = titleOf(item, draft).trim() || null
  if (draft.choice?.kind === 'payback') return draft.payback ? { name, categoryId: null, paybackOf: draft.payback.transactionId } : null
  return draft.choice ? { name, categoryId: draft.choice.categoryId, paybackOf: null } : null
}

/** What swipe right, → / Enter and the primary button do: file `draft`, or (`null`) say what's missing. */
export function primaryAction(item: CatchUpItem, draft: Draft, categories: readonly Category[]): { label: string; draft: Draft | null } {
  if (draft.choice?.kind === 'payback') return draft.payback ? { label: 'Confirm', draft } : { label: 'Pick an expense', draft: null }
  if (draft.choice) return { label: 'Confirm', draft }
  const proposed = proposedCategory(item, categories)
  if (isPicking(item, draft, categories) || !proposed) return { label: 'Pick a category', draft: null }
  return { label: 'Confirm', draft: { ...draft, choice: { kind: 'category', categoryId: proposed.category.id } } }
}

/** Back from the expense picker: the card as it was. */
export const backToFront = (draft: Draft): Draft => ({ ...draft, choice: undefined, payback: null })
