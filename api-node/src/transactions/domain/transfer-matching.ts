/**
 * Transfers between the user's own accounts: two rows, one in each account,
 * that cancel out. Pure, so every rule is unit-tested.
 *
 * Two rows are candidate legs of the same transfer when ALL hold:
 * - different accounts (both tracked by WIMM)
 * - opposite signs and the same absolute amount (to the cent) and currency
 * - dates (when it happened) at most `maxDaysApart` apart
 * - neither is in a group yet, neither is missing from the bank feed
 *
 * A pair is only matched when it's unambiguous in BOTH directions: the row
 * has exactly one candidate, and that candidate has exactly one candidate
 * (the row). Anything else is left alone, never guessed.
 */

export type TransferRow = {
  id: string
  accountId: string
  /** Signed: money in positive, money out negative. */
  amount: number
  currency: string
  /** When it happened. */
  date: Date
  groupId: string | null
  missingSince: Date | null
}

export type TransferMatch =
  | { kind: 'match'; otherId: string; outgoingId: string }
  | { kind: 'ambiguous'; candidateIds: string[] }
  | { kind: 'none' }

export const TRANSFER_MAX_DAYS_APART = 3
const DAY_MS = 24 * 60 * 60 * 1000

const cents = (amount: number) => Math.round(amount * 100)

function isFree(row: TransferRow) {
  return !row.groupId && !row.missingSince
}

/** Rows in `pool` that could be the other leg of `row`. */
export function transferCandidates(
  row: TransferRow,
  pool: TransferRow[],
  options: { counterpartAccountId?: string; maxDaysApart?: number } = {}
): TransferRow[] {
  const maxDays = options.maxDaysApart ?? TRANSFER_MAX_DAYS_APART
  if (!isFree(row) || cents(row.amount) === 0) return []
  return pool.filter(
    (other) =>
      other.id !== row.id &&
      isFree(other) &&
      other.accountId !== row.accountId &&
      (!options.counterpartAccountId ||
        other.accountId === options.counterpartAccountId) &&
      cents(other.amount) === -cents(row.amount) &&
      other.currency === row.currency &&
      Math.abs(other.date.getTime() - row.date.getTime()) <= maxDays * DAY_MS
  )
}

/**
 * `pool` may or may not contain `row` itself.
 *
 * @param counterpartAccountId the WIMM account the bank says the money went
 *   to / came from (from the counterpart IBAN), when known.
 */
export function matchTransfer(
  row: TransferRow,
  pool: TransferRow[],
  options: { counterpartAccountId?: string; maxDaysApart?: number } = {}
): TransferMatch {
  const candidates = transferCandidates(row, pool, options)
  if (candidates.length === 0) return { kind: 'none' }
  if (candidates.length > 1) {
    return {
      kind: 'ambiguous',
      candidateIds: candidates.map((c) => c.id),
    }
  }

  const [other] = candidates
  const everyone = pool.some((candidate) => candidate.id === row.id)
    ? pool
    : [...pool, row]
  const backwards = transferCandidates(other, everyone, {
    maxDaysApart: options.maxDaysApart,
  })
  if (backwards.length !== 1) {
    return {
      kind: 'ambiguous',
      candidateIds: [other.id, ...backwards.map((c) => c.id)].filter(
        (id, index, all) => id !== row.id && all.indexOf(id) === index
      ),
    }
  }
  return {
    kind: 'match',
    otherId: other.id,
    outgoingId: row.amount < 0 ? row.id : other.id,
  }
}
