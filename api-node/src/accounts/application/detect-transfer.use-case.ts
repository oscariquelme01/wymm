import { Injectable, Inject, Logger } from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from 'src/transactions/domain/transactions.repository.interface'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from '../domain/accounts.repository.interface'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import { Transaction } from 'src/transactions/domain/transaction.entity'
import {
  matchTransfer,
  TRANSFER_MAX_DAYS_APART,
  TransferMatch,
} from 'src/transactions/domain/transfer-matching'
import { TransactionGroupsService } from 'src/transactions/application/transaction-groups.service'
import { InternalStateException } from 'src/common/exceptions/domain-exceptions'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Runs for every row a sync inserts: if it's one leg of a transfer between
 * two WIMM accounts and the other leg is already stored, both go into a
 * group in the Transfers category (excluded from totals). Whichever leg
 * arrives first just waits; the second one completes the pair.
 */
@Injectable()
export class DetectTransferUseCase {
  private readonly logger = new Logger(DetectTransferUseCase.name)

  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository,
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accountsRepository: AccountsRepository,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categoriesRepository: CategoriesRepository,
    private readonly groupsService: TransactionGroupsService
  ) {}

  async execute(
    transaction: Transaction,
    counterpartIban?: string
  ): Promise<TransferMatch> {
    // Wide enough for the backwards check (the other leg's own window).
    const span = 2 * TRANSFER_MAX_DAYS_APART * DAY_MS
    const pool = await this.transactionsRepository.findTransferPool({
      absoluteAmount: Math.abs(transaction.amount),
      currency: transaction.currency,
      from: new Date(transaction.date.getTime() - span),
      to: new Date(transaction.date.getTime() + span),
    })
    const row = pool.find((candidate) => candidate.id === transaction.id)
    if (!row) return { kind: 'none' }

    const counterpartAccountId = counterpartIban
      ? (await this.accountsRepository.findOneBy({ iban: counterpartIban }))?.id
      : undefined

    const result = matchTransfer(row, pool, { counterpartAccountId })
    if (result.kind === 'ambiguous') {
      this.logger.log(
        `Transaction ${row.id}: ${result.candidateIds.length + 1} rows could form a transfer; not guessing`
      )
    }
    if (result.kind !== 'match') return result

    const transfers = await this.categoriesRepository.findOneBy({
      systemKey: 'transfers',
    })
    if (!transfers) {
      throw new InternalStateException('The Transfers root category is missing')
    }
    await this.groupsService.create(
      {
        transactionIds: [row.id, result.otherId],
        categoryId: transfers.id,
        anchorTransactionId: result.outgoingId,
      },
      'transfer'
    )
    this.logger.log(
      `Grouped transfer of ${Math.abs(row.amount)} ${row.currency}: ${row.id} <-> ${result.otherId}`
    )
    return result
  }
}
