import { Inject, Injectable } from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from 'src/transactions/domain/transactions.repository.interface'

@Injectable()
export default class GetCashflowUseCase {
  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository
  ) {}

  async execute(startDate?: Date, endDate?: Date, categoryId?: string) {
    const income = await this.transactionsRepository.calculateTotal({
      startDate,
      endDate,
      direction: 'in',
      categoryId,
    })
    const expenses = await this.transactionsRepository.calculateTotal({
      startDate,
      endDate,
      direction: 'out',
      categoryId,
    })

    return income - expenses
  }
}
