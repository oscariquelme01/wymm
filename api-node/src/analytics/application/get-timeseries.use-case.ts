import { Inject, Injectable } from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionDirectionFilter,
  type TransactionsRepository,
} from 'src/transactions/domain/transactions.repository.interface'

@Injectable()
export default class GetTimeseriesUseCase {
  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository
  ) {}

  async execute(
    interval: 'day' | 'week' | 'month',
    startDate?: Date,
    endDate?: Date,
    direction?: TransactionDirectionFilter,
    categoryId?: string
  ) {
    return this.transactionsRepository.getTimeseries(
      interval,
      {
        startDate,
        endDate,
        direction,
        categoryId,
      }
    )
  }
}
