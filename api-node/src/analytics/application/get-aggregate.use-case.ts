import { Inject, Injectable } from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionDirectionFilter,
  type TransactionsRepository,
} from 'src/transactions/domain/transactions.repository.interface'

@Injectable()
export default class GetAggregateUseCase {
  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository
  ) {}

  async execute(startDate?: Date, endDate?: Date, direction?: TransactionDirectionFilter, categoryId?: string) {
    return this.transactionsRepository.calculateTotal({
      startDate,
      endDate,
      direction,
      categoryId,
    })
  }
}
