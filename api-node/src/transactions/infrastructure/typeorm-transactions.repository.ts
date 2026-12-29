import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { Transaction } from '../domain/transaction.entity'
import { TransferRow } from '../domain/transfer-matching'
import { TransactionsRepository } from '../domain/transactions.repository.interface'
import { Brackets, In } from 'typeorm'

export class TypeORMTransactionsRepository
  extends TypeORMBaseRepository<Transaction>
  implements TransactionsRepository
{
  protected module = APP_MODULES.TRANSACTIONS

  async findTransferPool(options: {
    absoluteAmount: number
    currency: string
    from: Date
    to: Date
  }): Promise<TransferRow[]> {
    const rows = await this.repository()
      .createQueryBuilder('transaction')
      .select([
        'transaction.id AS id',
        'transaction.accountId AS "accountId"',
        'transaction.amount AS amount',
        'transaction.currency AS currency',
        'transaction.date AS date',
        'transaction.groupId AS "groupId"',
        'transaction.missingSince AS "missingSince"',
      ])
      .where('ABS(transaction.amount) = :amount', {
        amount: options.absoluteAmount,
      })
      .andWhere('transaction.currency = :currency', {
        currency: options.currency,
      })
      .andWhere('transaction.date BETWEEN :from AND :to', {
        from: options.from,
        to: options.to,
      })
      .getRawMany<TransferRow & { amount: string }>()
    return rows.map((row) => ({ ...row, amount: parseFloat(row.amount) }))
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
}
