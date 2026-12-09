import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { Transaction, TransactionTypes } from './transaction.entity'

export const TRANSACTIONS_REPOSITORY = 'TRANSACTIONS_REPOSITORY'

export type OptionalQueryParams = {
  startDate?: Date
  endDate?: Date
  type?: TransactionTypes
  accountId?: string
  minAmount?: number
  maxAmount?: number
  categoryId?: string
}

export interface TransactionsRepository extends BaseRepository<Transaction> {
  findAll(optionalParams: OptionalQueryParams): Promise<Transaction[]>
  calculateTotal(optionalParams: OptionalQueryParams): Promise<number>

  getTimeseries(
    interval: 'day' | 'week' | 'month',
    optionalParams: OptionalQueryParams
  ): Promise<{ date: Date; amount: number }[]>

  findTransferCandidates(
    transaction: Transaction,
    counterpartAccountId?: string
  ): Promise<Transaction[]>

  linkTransfer(
    transactionIds: string[],
    transferGroupId: string
  ): Promise<void>

  /**
   * Rows a sync of this account may need to match: everything dated on/after
   * `since` (all rows when null), every row currently marked missing, and any
   * row carrying one of `entryReferences` regardless of its date.
   */
  findForReconciliation(
    accountId: string,
    options: { since: Date | null; entryReferences: string[] }
  ): Promise<Transaction[]>
}
