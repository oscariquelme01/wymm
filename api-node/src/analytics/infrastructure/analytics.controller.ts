import { Controller, Get, Query } from '@nestjs/common'
import GetAggregateUseCase from '../application/get-aggregate.use-case'
import GetTimeseriesUseCase from '../application/get-timeseries.use-case'
import GetCashflowUseCase from '../application/get-cashflow.use-case'
import type { TransactionDirectionFilter } from 'src/transactions/domain/transactions.repository.interface'

/** Interim (replaced by analytics v2): the old type param maps to a direction. */
const directionOf = (type?: string): TransactionDirectionFilter | undefined =>
  type === 'INCOME' ? 'in' : type === 'EXPENSE' ? 'out' : undefined

@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly getAggregateUseCase: GetAggregateUseCase,
    private readonly getTimeseriesUseCase: GetTimeseriesUseCase,
    private readonly getCashflowUseCase: GetCashflowUseCase
  ) {}

  @Get('aggregate')
  async getAggregate(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('type') type?: string,
    @Query('categoryId') categoryId?: string
  ) {
    return this.getAggregateUseCase.execute(
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      directionOf(type),
      categoryId
    )
  }

  @Get('timeseries')
  async getTimeseries(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('interval') interval: 'day' | 'week' | 'month',
    @Query('type') type?: string,
    @Query('categoryId') categoryId?: string
  ) {
    return this.getTimeseriesUseCase.execute(
      interval,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      directionOf(type),
      categoryId
    )
  }

  @Get('cashflow')
  async getCashflow(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('categoryId') categoryId?: string
  ) {
    return this.getCashflowUseCase.execute(
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      categoryId
    )
  }
}
