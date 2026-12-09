import { Inject, Injectable, Logger } from '@nestjs/common'
import { TransactionData } from 'src/banking/domain/IBanking-provider.interface'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from '../domain/transactions.repository.interface'
import {
  TRANSACTION_GROUPS_REPOSITORY,
  type TransactionGroupsRepository,
} from '../domain/transaction-groups.repository.interface'
import { Transaction } from '../domain/transaction.entity'
import {
  BankFields,
  parseFingerprint,
} from '../domain/reconciliation/bank-fields'
import { normalizeDescription } from '../domain/reconciliation/normalize'
import { addDays, toIsoDate } from '../domain/reconciliation/dates'
import {
  DEFAULT_RECONCILE_CONFIG,
  reconcile,
  ReconcilePlan,
  StoredRow,
} from '../domain/reconciliation/reconcile'

export interface ReconcileAccountResult {
  plan: ReconcilePlan
  /** Rows created by this sync, with the counterpart IBAN the bank reported (for transfer detection). */
  inserted: Array<{ transaction: Transaction; counterpartIban: string | null }>
}

/** Loads what a sync may match, reconciles the feed against it and writes the plan. */
@Injectable()
export class ReconcileAccountTransactionsUseCase {
  private readonly logger = new Logger(ReconcileAccountTransactionsUseCase.name)

  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository,
    @Inject(TRANSACTION_GROUPS_REPOSITORY)
    private readonly groupsRepository: TransactionGroupsRepository
  ) {}

  async execute(
    accountId: string,
    incoming: TransactionData[],
    options: { windowStart: string | null; now: Date; dryRun?: boolean }
  ): Promise<ReconcileAccountResult> {
    // Load a few days before the window too: near-identical pairing tolerates date gaps.
    const loadFrom = options.windowStart
      ? addDays(
          options.windowStart,
          -(
            DEFAULT_RECONCILE_CONFIG.dateToleranceDays +
            DEFAULT_RECONCILE_CONFIG.windowMarginDays
          )
        )
      : null
    const stored = await this.transactionsRepository.findForReconciliation(
      accountId,
      {
        since: loadFrom ? new Date(`${loadFrom}T00:00:00Z`) : null,
        entryReferences: incoming.flatMap((t) =>
          t.entryReference ? [t.entryReference] : []
        ),
      }
    )

    const plan = reconcile(stored.map(toStoredRow), incoming, options)
    for (const warning of plan.warnings)
      this.logger.warn(`Account ${accountId}: ${warning}`)

    const inserted = options.dryRun
      ? []
      : await this.apply(accountId, plan, options.now, stored)
    return { plan, inserted }
  }

  private async apply(
    accountId: string,
    plan: ReconcilePlan,
    now: Date,
    stored: Transaction[]
  ) {
    for (const id of plan.deletes) {
      await this.transactionsRepository.delete({ id })
    }
    if (plan.deletes.length) {
      // A group needs 2 members: one that lost a member to the bank dissolves.
      const dissolved = await this.groupsRepository.dissolveUndersized()
      if (dissolved.length)
        this.logger.log(
          `Account ${accountId}: dissolved ${dissolved.length} group(s) left with one transaction`
        )
    }
    for (const id of plan.markMissing) {
      await this.transactionsRepository.update({ id }, { missingSince: now })
    }
    for (const id of plan.restores) {
      await this.transactionsRepository.update({ id }, { missingSince: null })
    }
    for (const { id, fields } of plan.updates) {
      const previous = stored.find((row) => row.id === id)!
      const snapshot = previous.fingerprint
        ? parseFingerprint(previous.fingerprint)
        : null
      const renamed =
        snapshot &&
        normalizeDescription(previous.description) !==
          snapshot.normalizedDescription
      await this.transactionsRepository.update(
        { id },
        {
          ...bankColumns(fields),
          ...(renamed ? { description: previous.description } : {}),
          missingSince: null,
        }
      )
    }

    const inserted: ReconcileAccountResult['inserted'] = []
    for (const fields of plan.inserts) {
      const transaction = await this.transactionsRepository.save({
        ...bankColumns(fields),
        missingSince: null,
        account: { id: accountId },
      })
      inserted.push({ transaction, counterpartIban: fields.counterpartIban })
    }
    return inserted
  }
}

function bankColumns(fields: BankFields) {
  return {
    entryReference: fields.entryReference,
    bankStatus: fields.bankStatus,
    fingerprint: fields.fingerprint,
    amount: signedAmount(fields),
    currency: fields.currency,
    date: new Date(`${fields.date}T00:00:00Z`),
    valueDate: fields.valueDate,
    bookingDate: fields.bookingDate,
    transactionDate: fields.transactionDate,
    description: fields.description,
    creditorName: fields.creditorName ?? undefined,
    debtorName: fields.debtorName ?? undefined,
  }
}

/** Bank fields carry an absolute amount plus a direction; rows store it signed. */
function signedAmount(fields: BankFields): number {
  return fields.direction === 'DBIT' ? -fields.amount : fields.amount
}

function toStoredRow(t: Transaction): StoredRow {
  return {
    id: t.id!,
    entryReference: t.entryReference,
    bankStatus: t.bankStatus,
    fingerprint: t.fingerprint,
    // Reconciliation works in bank terms (absolute amount; direction lives in the fingerprint).
    amount: Math.abs(t.amount),
    currency: t.currency,
    date: toIsoDate(t.date),
    bookingDate: t.bookingDate,
    valueDate: t.valueDate,
    transactionDate: t.transactionDate,
    creditorName: t.creditorName ?? null,
    debtorName: t.debtorName ?? null,
    missingSince: t.missingSince,
    createdAt: t.createdAt!,
  }
}
