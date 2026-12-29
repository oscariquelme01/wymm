import { Injectable, Inject, Logger, ConflictException } from '@nestjs/common'
import {
  BANKING_PROVIDER,
  type IBankingProvider,
} from 'src/banking/domain/IBanking-provider.interface'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from 'src/accounts/domain/accounts.repository.interface'
import {
  TRANSACTION_MANAGER,
  type TransactionManager,
} from 'src/db/domain/transaction-manager.interface'
import { Account } from '../domain/account.entity'
import { ReconcileAccountTransactionsUseCase } from 'src/transactions/application/reconcile-account-transactions.use-case'
import { DetectTransferUseCase } from './detect-transfer.use-case'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'
import { addDays } from 'src/transactions/domain/reconciliation/dates'
import { ReconcilePlan } from 'src/transactions/domain/reconciliation/reconcile'
import { SuggestTransactionsUseCase } from 'src/catch-up/application/suggest-transactions.use-case'
import { CatchUpService } from 'src/catch-up/application/catch-up.service'
import { PushService } from 'src/push/application/push.service'
import { catchUpNotification } from 'src/push/domain/push'

/**
 * Every sync (cron, manual, first one after connecting a bank) fetches a window
 * relative to today: 14 days, or 90 days on Sundays (Europe/Madrid) to catch
 * late bookings and outages. No sync state is stored.
 */
export const SYNC_LOOKBACK_DAYS = 14
export const SUNDAY_LOOKBACK_DAYS = 90

export function syncWindowStart(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)!.value
  const today = `${part('year')}-${part('month')}-${part('day')}`
  return addDays(
    today,
    -(part('weekday') === 'Sun' ? SUNDAY_LOOKBACK_DAYS : SYNC_LOOKBACK_DAYS)
  )
}

export interface AccountSyncReport {
  accountId: string
  accountName: string
  /** YYYY-MM-DD the fetch started from. */
  windowStart: string
  fetched: number
  inserted: number
  updated: {
    entry_reference: number
    fingerprint: number
    near_identical: number
  }
  restored: number
  markedMissing: number
  deleted: number
  unchanged: number
  warnings: string[]
  /** Full plan, only on dry runs (for review). */
  plan?: ReconcilePlan
}

export interface SyncResult {
  accountsSynced: number
  newTransactions: number
  errors: string[]
  accounts: AccountSyncReport[]
}

export interface SyncOptions {
  /** Sync a single account instead of all of them. */
  accountId?: string
  /**
   * Fetch and compute the reconciliation plan without database writes.
   * Skips transfer detection and balances. Still uses bank requests.
   */
  dryRun?: boolean
}

@Injectable()
export default class SyncAccountsUseCase {
  private readonly logger = new Logger(SyncAccountsUseCase.name)
  private running = false

  constructor(
    private readonly reconcileAccountTransactionsUseCase: ReconcileAccountTransactionsUseCase,
    private readonly detectTransferUseCase: DetectTransferUseCase,
    @Inject(TRANSACTION_MANAGER)
    private readonly transactionManager: TransactionManager,
    @Inject(BANKING_PROVIDER)
    private readonly bankingProvider: IBankingProvider,
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accountsRepository: AccountsRepository,
    private readonly suggestTransactionsUseCase: SuggestTransactionsUseCase,
    private readonly catchUp: CatchUpService,
    private readonly push: PushService
  ) {}

  async execute(options: SyncOptions = {}): Promise<SyncResult> {
    if (this.running) throw new ConflictException('A sync is already running')
    this.running = true
    try {
      return await this.executeAccounts(options)
    } finally {
      this.running = false
    }
  }

  private async executeAccounts(options: SyncOptions): Promise<SyncResult> {
    const result: SyncResult = {
      accountsSynced: 0,
      newTransactions: 0,
      errors: [],
      accounts: [],
    }

    const accounts = options.accountId
      ? [await this.findAccount(options.accountId)]
      : await this.accountsRepository.find()

    this.logger.log(
      `Syncing ${accounts.length} account(s)${options.dryRun ? ' (dry run)' : ''}`
    )

    // One account failing (expired session, rate limit...) must not block the others.
    for (const account of accounts) {
      try {
        const report = await this.syncAccount(account, !!options.dryRun)
        result.accounts.push(report)
        result.accountsSynced++
        result.newTransactions += report.inserted
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        this.logger.error(
          `Failed to sync account ${account.name} (${account.id}): ${message}`
        )
        result.errors.push(`${account.name}: ${message}`)
      }
    }

    if (!options.dryRun && result.newTransactions > 0) {
      await this.notifyCatchUp()
    }
    return result
  }

  /** New rows arrived: tell the user what's waiting. Never fails the sync. */
  private async notifyCatchUp() {
    try {
      const { count } = await this.catchUp.count()
      if (count > 0) await this.push.sendToAll(catchUpNotification(count))
    } catch (e) {
      this.logger.warn(
        `Catch-up notification failed: ${e instanceof Error ? e.message : String(e)}`
      )
    }
  }

  private async findAccount(accountId: string): Promise<Account> {
    const account = await this.accountsRepository.findOneBy({ id: accountId })
    if (!account) throw new EntityNotFoundException('Account', accountId)
    return account
  }

  private async syncAccount(
    account: Account,
    dryRun: boolean
  ): Promise<AccountSyncReport> {
    const now = new Date()
    const windowStart = syncWindowStart(now)

    // Bank I/O stays outside the database transaction.
    const incoming = await this.bankingProvider.getTransactions(
      account.externalId,
      { from: new Date(`${windowStart}T00:00:00Z`) }
    )
    this.logger.debug(
      `Account ${account.name}: fetched ${incoming.length} transactions since ${windowStart}`
    )

    const reconcileAccount = async () => {
      const reconciled = await this.reconcileAccountTransactionsUseCase.execute(
        account.id!,
        incoming,
        { windowStart, now, dryRun }
      )

      if (!dryRun) {
        for (const { transaction, counterpartIban } of reconciled.inserted) {
          await this.detectTransferUseCase.execute(
            transaction,
            counterpartIban ?? undefined
          )
        }
      }
      return reconciled
    }
    const { plan, inserted } = dryRun
      ? await reconcileAccount()
      : await this.inTransaction(true, reconcileAccount)

    // Balance is informational: its failure must not undo a good transaction sync.
    if (!dryRun) await this.syncBalance(account)
    // LLM names/categories for the new unreviewed rows; never fails the sync.
    if (!dryRun && inserted.length) {
      await this.suggestTransactionsUseCase.execute(
        inserted.map(({ transaction }) => transaction.id!)
      )
    }

    const updated = { entry_reference: 0, fingerprint: 0, near_identical: 0 }
    for (const update of plan.updates) updated[update.reason]++
    const report: AccountSyncReport = {
      accountId: account.id!,
      accountName: account.name,
      windowStart,
      fetched: incoming.length,
      inserted: plan.inserts.length,
      updated,
      restored: plan.restores.length,
      markedMissing: plan.markMissing.length,
      deleted: plan.deletes.length,
      unchanged: plan.unchanged,
      warnings: plan.warnings,
    }
    this.logger.log(`Account ${account.name}: ${JSON.stringify(report)}`)
    return dryRun ? { ...report, plan } : report
  }

  private async inTransaction<T>(
    commit: boolean,
    fn: () => Promise<T>
  ): Promise<T> {
    await this.transactionManager.start()
    let result: T
    try {
      result = await this.transactionManager.run(fn)
    } catch (e) {
      await this.transactionManager.rollback()
      throw e
    }
    if (commit) await this.transactionManager.commit()
    else await this.transactionManager.rollback()
    return result
  }

  private async syncBalance(account: Account) {
    try {
      const balance = await this.bankingProvider.getBalance(account.externalId)
      await this.accountsRepository.update(
        { id: account.id },
        { balance: balance.amount }
      )
    } catch (e) {
      this.logger.warn(
        `Account ${account.name}: balance sync failed: ${e instanceof Error ? e.message : String(e)}`
      )
    }
  }
}
