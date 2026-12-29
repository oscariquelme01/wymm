import { AccountRole } from 'src/accounts/domain/account.entity'
import { collapseGroups } from 'src/transactions/domain/transaction-group.entity'
import { SuggestionConfidence } from './transaction-suggestion.entity'
import {
  parseTaxDetailsInput,
  TaxDetailsInput,
} from 'src/transactions/domain/tax'

/**
 * The catch-up queue's shapes and rules. Pure, so they're unit-tested.
 * Amounts are signed euros (money in > 0); dates are YYYY-MM-DD.
 */

export type Proposal = {
  name: string | null
  categoryId: string | null
  confidence: SuggestionConfidence
  reasoning: string
}

export type CatchUpMember = {
  id: string
  date: string
  amount: number
  description: string
  name: string | null
}

export type CatchUpItem = {
  /** Transaction id, or group id when kind = 'group'. */
  id: string
  kind: 'transaction' | 'group'
  /** A group's is its main transaction's date (same rule as analytics). */
  date: string
  /** A group's is the sum of its present members. */
  amount: number
  /** The bank's text (a group's main transaction's). */
  description: string
  /** transactions.name, or the group's name. */
  name: string | null
  account: { id: string; institution: string; role: AccountRole | null }
  /** Present members, for groups only. */
  members: CatchUpMember[]
  /** Transactions only: the LLM suggestion, if any. */
  proposal: Proposal | null
}

/** One present transaction that is part of the queue (see the read model). */
export type QueueRow = CatchUpMember & {
  account: CatchUpItem['account']
  group: {
    id: string
    name: string | null
    anchorTransactionId: string | null
  } | null
  proposal: Proposal | null
}

export type PaybackCandidate = {
  transactionId: string
  groupId: string | null
  /** transactions.name, else the description. */
  name: string
  date: string
  /** The group's total when the expense is grouped, else its own amount. */
  amount: number
  /** Money-in members of its group (0 when ungrouped). */
  paybacks: number
}

const byDateThenId = (
  a: { date: string; id: string },
  b: { date: string; id: string }
) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)

/** Turns queue rows into items: one per ungrouped row, one per group. Oldest first. */
export function buildCatchUpItems(rows: QueueRow[]): CatchUpItem[] {
  return collapseGroups(rows, (row) => row.group)
    .map((unit): CatchUpItem => {
      if (unit.kind === 'transaction') {
        const { row } = unit
        return {
          id: row.id,
          kind: 'transaction',
          date: row.date,
          amount: row.amount,
          description: row.description,
          name: row.name,
          account: row.account,
          members: [],
          proposal: row.proposal,
        }
      }
      return {
        id: unit.id,
        kind: 'group',
        date: unit.anchor.date,
        amount: unit.amount,
        description: unit.anchor.description,
        name: unit.anchor.group!.name,
        account: unit.anchor.account,
        members: unit.members.map(
          ({ id, date, amount, description, name }) => ({
            id,
            date,
            amount,
            description,
            name,
          })
        ),
        proposal: null,
      }
    })
    .sort(byDateThenId)
}

export type ResolveInput = {
  /** Trimmed; empty is null. */
  name: string | null
  categoryId: string | null
  /** The expense this money-in transaction pays back. */
  paybackOf: string | null
  /** Transactions only; every part present (null when it doesn't apply). */
  tax: Required<TaxDetailsInput>
}

/** Validates POST /catch-up/:id/resolve's body. Returns an error message or the input. */
export function parseResolveInput(
  body: unknown
): { error: string } | { input: ResolveInput } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { error: 'The body must be an object' }
  }
  const {
    name,
    categoryId,
    paybackOf,
    invoice,
    taxPayment,
    business,
    ...rest
  } = body as Record<string, unknown>
  if (Object.keys(rest).length) {
    return { error: `Unknown fields: ${Object.keys(rest).join(', ')}` }
  }
  if (name !== undefined && name !== null && typeof name !== 'string') {
    return { error: 'name must be a string or null' }
  }
  for (const [field, value] of [
    ['categoryId', categoryId],
    ['paybackOf', paybackOf],
  ] as const) {
    if (value !== undefined && value !== null && typeof value !== 'string') {
      return { error: `${field} must be an id or null` }
    }
  }
  const tax = parseTaxDetailsInput({ invoice, taxPayment, business })
  if ('error' in tax) return tax
  const input: ResolveInput = {
    name: name?.trim() || null,
    categoryId: (categoryId as string | null | undefined) ?? null,
    paybackOf: (paybackOf as string | null | undefined) ?? null,
    // Absent parts are null: resolving sets the whole tax set.
    tax: {
      invoice: tax.details.invoice ?? null,
      taxPayment: tax.details.taxPayment ?? null,
      business: tax.details.business ?? null,
    },
  }
  if (!input.categoryId === !input.paybackOf) {
    return { error: 'Send exactly one of categoryId or paybackOf' }
  }
  return { input }
}

/** What "undo" must do to put a resolved item back in the queue. */
export type UndoAction =
  /** A transaction resolved with a category: drop it, clear the name. */
  | 'uncategorize'
  /** A transaction resolved as a payback: leave the group, clear the name. */
  | 'leave-group'
  /** A group resolved: clear its category and name. */
  | 'reopen-group'

export type UndoState =
  | { kind: 'group'; categoryId: string | null }
  | {
      kind: 'transaction'
      categorized: boolean
      group: { source: string; anchorTransactionId: string | null } | null
    }

/** Null when there's nothing to undo (already unreviewed, or not something catch-up resolves). */
export function planUndo(state: UndoState, id: string): UndoAction | null {
  if (state.kind === 'group') return state.categoryId ? 'reopen-group' : null
  if (!state.group) return state.categorized ? 'uncategorize' : null
  return state.group.source === 'user' && state.group.anchorTransactionId !== id
    ? 'leave-group'
    : null
}
