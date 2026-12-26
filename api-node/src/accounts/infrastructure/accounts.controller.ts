import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common'
import SyncAccountsUseCase from '../application/sync-accounts.use-case'
import { GetAccountsUseCase } from '../application/get-accounts.use-case'
import { DeleteAccountUseCase } from '../application/delete-account.use-case'
import {
  UpdateAccountUseCase,
  type UpdateAccountInput,
} from '../application/update-account.use-case'

@Controller('accounts')
export class AccountsController {
  constructor(
    private readonly syncAccountsUseCase: SyncAccountsUseCase,
    private readonly getAccountsUseCase: GetAccountsUseCase,
    private readonly deleteAccountUseCase: DeleteAccountUseCase,
    private readonly updateAccountUseCase: UpdateAccountUseCase
  ) {}

  @Get()
  async getAccounts() {
    return await this.getAccountsUseCase.execute()
  }

  @Post('sync-accounts')
  async syncAccounts() {
    return await this.syncAccountsUseCase.execute()
  }

  @Post(':id/sync')
  async syncAccount(@Param('id', ParseUUIDPipe) id: string) {
    return await this.syncAccountsUseCase.execute({ accountId: id })
  }

  @Patch(':id')
  async updateAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAccountInput
  ) {
    return await this.updateAccountUseCase.execute(id, body ?? {})
  }

  @Delete(':id')
  async deleteAccount(@Param('id', ParseUUIDPipe) id: string) {
    return await this.deleteAccountUseCase.execute(id)
  }
}
