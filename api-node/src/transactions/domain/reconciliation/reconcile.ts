import { TransactionData } from 'src/banking/domain/IBanking-provider.interface'
import {
  BankFields,
  FingerprintParts,
  parseFingerprint,
  toBankFields,
} from './bank-fields'
import { addDays, daysBetween, elapsedDays } from './dates'
import { descriptionSimilarity, normalizeDescription } from './normalize'

/**
 * Reconciles one account's bank feed against what is stored.
 *
 * Identity and booking status are separate. entry_reference identifies a row
 * across fetches, including PDNG rows. Id-less rows use fallback matching;
 * an absent ID alone does not establish whether funds have settled.
 *
 *   1. entry_reference          exact, for rows that have one
 *   2. fingerprint              exact bank snapshot, against provisional rows
 *   3. near identical           provisional rows that vanished this sync (or are
 *                               in their grace period) paired with unmatched
 *                               arrivals: same direction/currency, close date,
 *                               sane amount ratio, similar counterparty; mutual
 *                               best match only, otherwise no pairing
 *   4. otherwise                insert
 *
 * Removal: a removable row (no id, or not BOOK) that the feed stops returning is
 * marked missing (hidden from totals) and deleted after a grace period unless a
 * later sync matches it. Settled BOOK rows are never deleted by sync.
 *
 * Pure: no I/O, so every scenario is unit-testable.
 */

export interface StoredRow {
  id: string
  entryReference: string | null
  bankStatus: string | null
  /** Null only for rows synced before reconciliation existed; those always have an entryReference. */
  fingerprint: string | null
  amount: number
  currency: string
  /** YYYY-MM-DD, when it happened */
  date: string
  bookingDate?: string | null
  valueDate?: string | null
  transactionDate?: string | null
  creditorName: string | null
  debtorName: string | null
  missingSince: Date | null
  createdAt: Date
}

export interface ReconcileConfig {
  /** Max days between the provisional and settled dates for near-identical pairing. */
  dateToleranceDays: number
  /** Settled amount must be within [min, max] × provisional amount. */
  minAmountRatio: number
  maxAmountRatio: number
  /** Minimum Jaccard similarity of counterparty / description words. */
  minSimilarity: number
  /** How long a missing removable row is kept (hidden) before deletion. */
  gracePeriodDays: number
  /** Rows dated this close to the window start may sit outside the bank's filter; never mark them missing. */
  windowMarginDays: number
}

export const DEFAULT_RECONCILE_CONFIG: ReconcileConfig = {
  dateToleranceDays: 3,
  minAmountRatio: 0.2,
  maxAmountRatio: 2,
  minSimilarity: 0.6,
  gracePeriodDays: 3,
  windowMarginDays: 3,
}

export interface ReconcileOptions {
  now: Date
  /** YYYY-MM-DD the fetch started from; null means every stored row was covered by the fetch. */
  windowStart: string | null
  config?: Partial<ReconcileConfig>
}

export type MatchReason = 'entry_reference' | 'fingerprint' | 'near_identical'

export interface ReconcilePlan {
  inserts: BankFields[]
  /** Matched rows whose bank data changed. Applying an update also clears missingSince. */
  updates: Array<{ id: string; fields: BankFields; reason: MatchReason }>
  /** Matched rows with unchanged bank data that were marked missing before. */
  restores: string[]
  markMissing: string[]
  deletes: string[]
  /** Matched rows that need no write. */
  unchanged: number
  warnings: string[]
}

export function reconcile(
  stored: StoredRow[],
  incoming: TransactionData[],
  options: ReconcileOptions
): ReconcilePlan {
  const config = { ...DEFAULT_RECONCILE_CONFIG, ...options.config }
  const plan: ReconcilePlan = {
    inserts: [],
    updates: [],
    restores: [],
    markMissing: [],
    deletes: [],
    unchanged: 0,
    warnings: [],
  }

  const arrivals = dropDuplicateReferences(
    incoming.map((tx) => toBankFields(tx, options.now)),
    plan.warnings
  )
  const matched = new Set<string>()
  const resolve = (row: StoredRow, fields: BankFields, reason: MatchReason) => {
    matched.add(row.id)
    if (bankSnapshotChanged(row, fields))
      plan.updates.push({ id: row.id, fields, reason })
    else if (row.missingSince) plan.restores.push(row.id)
    else plan.unchanged++
  }

  // 1. entry_reference
  const byReference = new Map(
    stored.filter((r) => r.entryReference).map((r) => [r.entryReference!, r])
  )
  const afterReferences = arrivals.filter((fields) => {
    const row = fields.entryReference
      ? byReference.get(fields.entryReference)
      : undefined
    if (!row || matched.has(row.id)) return true
    resolve(row, fields, 'entry_reference')
    return false
  })

  // 2. fingerprint, against provisional rows only: a row with an id is a known,
  //    different transaction even if its fingerprint is identical.
  const provisional = stored
    .filter((r) => !r.entryReference && r.fingerprint)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  const queues = new Map<string, StoredRow[]>()
  for (const row of provisional)
    queues.set(row.fingerprint!, [...(queues.get(row.fingerprint!) ?? []), row])
  const afterFingerprints = afterReferences.filter((fields) => {
    const row = queues.get(fields.fingerprint)?.shift() // identical purchases pair up in order
    if (!row) return true
    resolve(row, fields, 'fingerprint')
    return false
  })

  // 3. near identical
  const isCovered = (row: StoredRow) =>
    options.windowStart === null ||
    row.date >= addDays(options.windowStart, config.windowMarginDays)
  const vanished = provisional.filter(
    (r) => !matched.has(r.id) && (r.missingSince || isCovered(r))
  )
  const paired = new Set<BankFields>()
  for (const [row, fields] of pairNearIdentical(
    vanished,
    afterFingerprints,
    config
  )) {
    resolve(row, fields, 'near_identical')
    paired.add(fields)
  }

  // 4. insert
  plan.inserts = afterFingerprints.filter((fields) => !paired.has(fields))

  // Removal
  for (const row of stored) {
    if (matched.has(row.id)) continue
    const removable = !row.entryReference || row.bankStatus !== 'BOOK'
    if (!removable) continue

    if (row.missingSince) {
      if (elapsedDays(row.missingSince, options.now) >= config.gracePeriodDays)
        plan.deletes.push(row.id)
    } else if (isCovered(row)) {
      plan.markMissing.push(row.id)
    }
  }

  return plan
}

/** Collapse identical repeated rows; conflicting identities require a retry/review. */
function dropDuplicateReferences(
  arrivals: BankFields[],
  warnings: string[]
): BankFields[] {
  const seen = new Map<string, BankFields>()
  return arrivals.filter((fields) => {
    if (!fields.entryReference) return true
    const previous = seen.get(fields.entryReference)
    if (!previous) {
      seen.set(fields.entryReference, fields)
      return true
    }
    if (JSON.stringify(previous) !== JSON.stringify(fields)) {
      throw new Error('Conflicting rows share an entry_reference; sync aborted')
    }
    warnings.push(
      'Repeated identical entry_reference in bank feed; counted once'
    )
    return false
  })
}

function bankSnapshotChanged(row: StoredRow, fields: BankFields): boolean {
  return (
    row.fingerprint !== fields.fingerprint ||
    row.entryReference !== fields.entryReference ||
    row.bankStatus !== fields.bankStatus ||
    (row.bookingDate !== undefined && row.bookingDate !== fields.bookingDate) ||
    (row.valueDate !== undefined && row.valueDate !== fields.valueDate) ||
    (row.transactionDate !== undefined &&
      row.transactionDate !== fields.transactionDate) ||
    row.creditorName !== fields.creditorName ||
    row.debtorName !== fields.debtorName
  )
}

interface Candidate {
  row: StoredRow
  fields: BankFields
  similarity: number
  dateGap: number
  amountGap: number
}

function pairNearIdentical(
  vanished: StoredRow[],
  arrivals: BankFields[],
  config: ReconcileConfig
): Array<[StoredRow, BankFields]> {
  const candidates: Candidate[] = []
  for (const row of vanished) {
    // Compare against the bank snapshot, not editable columns.
    const snapshot = parseFingerprint(row.fingerprint!)
    if (!snapshot || snapshot.amount <= 0) continue

    for (const fields of arrivals) {
      if (
        fields.direction !== snapshot.direction ||
        fields.currency !== snapshot.currency
      )
        continue
      const dateGap = Math.abs(daysBetween(snapshot.date, fields.date))
      if (dateGap > config.dateToleranceDays) continue
      const ratio = fields.amount / snapshot.amount
      if (ratio < config.minAmountRatio || ratio > config.maxAmountRatio)
        continue
      const similarity = counterpartySimilarity(row, snapshot, fields)
      if (similarity < config.minSimilarity) continue

      candidates.push({
        row,
        fields,
        similarity,
        dateGap,
        amountGap: Math.abs(fields.amount - snapshot.amount),
      })
    }
  }

  const pairs: Array<[StoredRow, BankFields]> = []
  for (const row of vanished) {
    const rowBest = best(candidates.filter((c) => c.row === row))
    if (!rowBest) continue
    const arrivalBest = best(
      candidates.filter((c) => c.fields === rowBest.fields)
    )
    if (arrivalBest === rowBest) pairs.push([row, rowBest.fields])
  }
  return pairs
}

/** Structured counterparty names beat free text when both sides have one. */
function counterpartySimilarity(
  row: StoredRow,
  snapshot: FingerprintParts,
  fields: BankFields
): number {
  const rowName =
    snapshot.direction === 'DBIT' ? row.creditorName : row.debtorName
  const arrivalName =
    fields.direction === 'DBIT' ? fields.creditorName : fields.debtorName
  if (rowName && arrivalName) {
    return descriptionSimilarity(
      normalizeDescription(rowName),
      normalizeDescription(arrivalName)
    )
  }
  return descriptionSimilarity(
    snapshot.normalizedDescription,
    normalizeDescription(fields.description)
  )
}

/** The single best candidate, or null when the top two are indistinguishable. */
function best(candidates: Candidate[]): Candidate | null {
  if (!candidates.length) return null
  const sorted = [...candidates].sort(
    (a, b) =>
      b.similarity - a.similarity ||
      a.dateGap - b.dateGap ||
      a.amountGap - b.amountGap
  )
  const [first, second] = sorted
  if (
    second &&
    second.similarity === first.similarity &&
    second.dateGap === first.dateGap &&
    second.amountGap === first.amountGap
  ) {
    return null
  }
  return first
}
