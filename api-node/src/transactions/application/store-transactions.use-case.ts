import { TransactionData } from 'src/banking/domain/IBanking-provider.interface'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from '../domain/transactions.repository.interface'
import { Inject } from '@nestjs/common'
import { Transaction } from '../domain/transaction.entity'

export default class StoreTransactionsUseCase {
  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository
  ) {}

  async execute(accountId: string, transactions: Array<TransactionData>): Promise<Transaction[]> {
    const newTransactions: Transaction[] = []

    for (const transaction of transactions) {
      const existingTransaction = await this.transactionsRepository.findOneBy({
        externalId: transaction.externalId,
        account: { id: accountId },
      })

      if (!existingTransaction) {
        const savedTransaction = await this.transactionsRepository.save({
          ...transaction,
          account: { id: accountId },
          transactionCategorization: undefined,
        })

        newTransactions.push(savedTransaction)
      }
    }

    return newTransactions
  }
}
