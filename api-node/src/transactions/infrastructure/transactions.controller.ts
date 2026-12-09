import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common'
import { GetTransactionsUseCase } from '../application/get-transactions.use-case'
import {
  UpdateTransactionUseCase,
  type UpdateTransactionInput,
} from '../application/update-transaction.use-case'

@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly getTransactionsUseCase: GetTransactionsUseCase,
    private readonly updateTransactionUseCase: UpdateTransactionUseCase
  ) {}

  @Get()
  async getTransactions(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    /** 'in' (money in) or 'out' (money out). */
    @Query('direction') direction?: string,
    @Query('accountId') accountId?: string,
    /** Bounds on the absolute amount. */
    @Query('minAmount') minAmount?: string,
    @Query('maxAmount') maxAmount?: string,
    @Query('categoryId') categoryId?: string
  ) {
    if (direction !== undefined && direction !== 'in' && direction !== 'out') {
      throw new BadRequestException("direction must be 'in' or 'out'")
    }
    return await this.getTransactionsUseCase.execute({
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      direction,
      accountId,
      minAmount: minAmount ? parseFloat(minAmount) : undefined,
      maxAmount: maxAmount ? parseFloat(maxAmount) : undefined,
      categoryId,
    })
  }

  @Patch(':id')
  async updateTransaction(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransactionInput
  ) {
    return await this.updateTransactionUseCase.execute(id, body ?? {})
  }
}
