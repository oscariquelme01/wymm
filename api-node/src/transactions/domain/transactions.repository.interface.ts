import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { Transaction } from './transaction.entity'
import { TransferRow } from './transfer-matching'

export const TRANSACTIONS_REPOSITORY = 'TRANSACTIONS_REPOSITORY'

export type TransactionDirectionFilter = 'in' | 'out'

export type OptionalQueryParams = {
  startDate?: Date
  endDate?: Date
  /** 'in': money in (amount > 0), 'out': money out (amount < 0). */
  direction?: TransactionDirectionFilter
  accountId?: string
  /** Bounds on the absolute amount, e.g. "over €50" in either direction. */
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

  /**
   * Every row (any account, grouped or not) with this absolute amount and
   * currency dated in [from, to]: the input of transfer matching.
   */
  findTransferPool(options: {
    absoluteAmount: number
    currency: string
    from: Date
    to: Date
  }): Promise<TransferRow[]>

  findByIds(ids: string[]): Promise<Transaction[]>

  /** Puts the rows in a group, or takes them out with null. */
  setGroup(ids: string[], groupId: string | null): Promise<void>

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
