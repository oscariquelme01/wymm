import { Body, Controller, Param, ParseUUIDPipe, Patch } from '@nestjs/common'
import {
  UpdateTransactionUseCase,
  type UpdateTransactionInput,
} from '../application/update-transaction.use-case'

/** Listing lives in GET /activity; here only the user's edits. */
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly updateTransactionUseCase: UpdateTransactionUseCase
  ) {}

  @Patch(':id')
  async updateTransaction(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTransactionInput
  ) {
    return await this.updateTransactionUseCase.execute(id, body ?? {})
  }
}
