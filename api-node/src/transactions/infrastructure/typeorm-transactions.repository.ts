import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { Transaction } from '../domain/transaction.entity'
import {
  TransactionsRepository,
  OptionalQueryParams,
} from '../domain/transactions.repository.interface'
import { Brackets, In, SelectQueryBuilder } from 'typeorm'

export class TypeORMTransactionsRepository
  extends TypeORMBaseRepository<Transaction>
  implements TransactionsRepository
{
  protected module = APP_MODULES.TRANSACTIONS

  private buildOptionalQueryParams(
    query: SelectQueryBuilder<Transaction>,
    optionalParams: OptionalQueryParams
  ) {
    // Rows the bank stopped returning are in their grace period: never show or count them.
    query.andWhere('transaction.missingSince IS NULL')

    if (optionalParams.endDate) {
      const finalEndDate = new Date(optionalParams.endDate)
      finalEndDate.setHours(23, 59, 59, 999)
      query.andWhere('transaction.date <= :endDate', { endDate: finalEndDate })
    }

    if (optionalParams.startDate) {
      const finalStartDate = new Date(optionalParams.startDate)
      finalStartDate.setHours(0, 0, 0, 0)
      query.andWhere('transaction.date >= :startDate', {
        startDate: finalStartDate,
      })
    }

    if (optionalParams.direction === 'in') {
      query.andWhere('transaction.amount > 0')
    } else if (optionalParams.direction === 'out') {
      query.andWhere('transaction.amount < 0')
    }

    if (optionalParams.accountId) {
      query.andWhere('transaction.accountId = :accountId', {
        accountId: optionalParams.accountId,
      })
    }

    if (optionalParams.minAmount !== undefined) {
      query.andWhere('ABS(transaction.amount) >= :minAmount', {
        minAmount: optionalParams.minAmount,
      })
    }

    if (optionalParams.maxAmount !== undefined) {
      query.andWhere('ABS(transaction.amount) <= :maxAmount', {
        maxAmount: optionalParams.maxAmount,
      })
    }

    if (optionalParams.categoryId) {
      query.andWhere('categorization.categoryId = :categoryId', {
        categoryId: optionalParams.categoryId,
      })
    }
  }

  async findAll(
    optionalQueryParams: OptionalQueryParams
  ): Promise<Array<Transaction>> {
    const query = this.repository()
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.account', 'account')
      .leftJoinAndSelect('transaction.transactionCategorization', 'categorization')
      .leftJoinAndSelect('categorization.category', 'category')
      .leftJoinAndSelect('transaction.group', 'group')

    this.buildOptionalQueryParams(query, optionalQueryParams)

    return await query.getMany()
  }

  async calculateTotal(
    optionalQueryParams: OptionalQueryParams
  ): Promise<number> {
    const query = this.repository()
      .createQueryBuilder('transaction')
      // Interim (replaced by analytics v2): absolute sum, filter by direction.
      .select('SUM(ABS(transaction.amount))', 'total')
      .where('transaction.transferGroupId IS NULL')

    if (optionalQueryParams.categoryId) {
      query.innerJoin('transaction.transactionCategorization', 'categorization')
    }

    this.buildOptionalQueryParams(query, optionalQueryParams)

    const result = await query.getRawOne()
    return result.total ? parseFloat(result.total) : 0
  }

  async findTransferCandidates(
    transaction: Transaction,
    counterpartAccountId?: string
  ): Promise<Transaction[]> {
    const twoDaysMs = 2 * 24 * 60 * 60 * 1000
    const dateFrom = new Date(transaction.date.getTime() - twoDaysMs)
    const dateTo = new Date(transaction.date.getTime() + twoDaysMs)

    const query = this.repository()
      .createQueryBuilder('transaction')
      .andWhere('transaction.missingSince IS NULL')
      // The other leg goes the opposite way: same amount, opposite sign.
      .andWhere('transaction.amount = :amount', { amount: -transaction.amount })
      .andWhere('transaction.date BETWEEN :dateFrom AND :dateTo', {
        dateFrom,
        dateTo,
      })

    if (counterpartAccountId) {
      query.andWhere('transaction.accountId = :accountId', {
        accountId: counterpartAccountId,
      })
    } else {
      query.andWhere('transaction.accountId != :accountId', {
        accountId: transaction.account.id,
      })
    }

    return query.getMany()
  }

  async linkTransfer(
    transactionIds: string[],
    transferGroupId: string
  ): Promise<void> {
    await this.repository()
      .createQueryBuilder()
      .update()
      .set({ transferGroupId })
      .whereInIds(transactionIds)
      .execute()
  }

  async findByIds(ids: string[]): Promise<Transaction[]> {
    if (!ids.length) return []
    return this.repository().findBy({ id: In(ids) })
  }

  async setGroup(ids: string[], groupId: string | null): Promise<void> {
    if (!ids.length) return
    await this.repository().update({ id: In(ids) }, { groupId })
  }

  async findForReconciliation(
    accountId: string,
    options: { since: Date | null; entryReferences: string[] }
  ): Promise<Transaction[]> {
    const query = this.repository()
      .createQueryBuilder('transaction')
      .where('transaction.accountId = :accountId', { accountId })

    if (options.since) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where('transaction.date >= :since', {
            since: options.since,
          }).orWhere('transaction.missingSince IS NOT NULL')
          if (options.entryReferences.length) {
            qb.orWhere('transaction.entryReference IN (:...entryReferences)', {
              entryReferences: options.entryReferences,
            })
          }
        })
      )
    }

    return query.getMany()
  }

  async getTimeseries(
    interval: 'day' | 'week' | 'month',
    optionalParams: OptionalQueryParams
  ): Promise<{ date: Date; amount: number }[]> {
    const query = this.repository()
      .createQueryBuilder('transaction')
      .select(`DATE_TRUNC(:interval, transaction.date)`, 'date') // Use alias 'date'
      .addSelect('SUM(ABS(transaction.amount))', 'amount')
      .where('transaction.transferGroupId IS NULL')
      .groupBy(`DATE_TRUNC(:interval, transaction.date)`)
      .orderBy('date', 'ASC')
      .setParameter('interval', interval)

    if (optionalParams.categoryId) {
      query.innerJoin('transaction.transactionCategorization', 'categorization')
    }

    this.buildOptionalQueryParams(query, optionalParams)

    const result = await query.getRawMany()

    return result.map((item) => ({
      date: item.date,
      amount: item.amount ? parseFloat(item.amount) : 0,
    }))
  }
}
