import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { TypeORMAccountsRepository } from './infrastructure/typeorm-accounts.repository'
import AccountsSchema from './infrastructure/typeorm-accounts.schema'

import { ACCOUNTS_REPOSITORY } from './domain/accounts.repository.interface'
import SyncAccountsUseCase from './application/sync-accounts.use-case'
import { BankingModule } from 'src/banking/banking.module'
import { AccountsController } from './infrastructure/accounts.controller'
import { TransactionsModule } from 'src/transactions/transactions.module'
import { DbModule } from 'src/db/db.module'
import { SyncAccountsCron } from './infrastructure/sync-accounts.cron'

import { GetAccountsUseCase } from './application/get-accounts.use-case'
import { DeleteAccountUseCase } from './application/delete-account.use-case'
import { UpdateAccountUseCase } from './application/update-account.use-case'
import { DetectTransferUseCase } from './application/detect-transfer.use-case'
import { CategoriesModule } from 'src/categories/categories.module'
import { CatchUpModule } from 'src/catch-up/catch-up.module'
import { PushModule } from 'src/push/push.module'

@Module({
  controllers: [AccountsController],
  imports: [
    TypeOrmModule.forFeature([AccountsSchema]),
    BankingModule,
    TransactionsModule,
    DbModule,
    CategoriesModule,
    CatchUpModule,
    PushModule,
  ],
  providers: [
    SyncAccountsUseCase,
    GetAccountsUseCase,
    DeleteAccountUseCase,
    UpdateAccountUseCase,
    DetectTransferUseCase,
    SyncAccountsCron,
    {
      provide: ACCOUNTS_REPOSITORY,
      useClass: TypeORMAccountsRepository,
    },
  ],
  exports: [ACCOUNTS_REPOSITORY],
})
export class AccountsModule {}
