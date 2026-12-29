import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { TypeORMTransactionsRepository } from './infrastructure/typeorm-transactions.repository'
import TransactionsSchema from './infrastructure/typeorm-transactions.schema'
import { TRANSACTIONS_REPOSITORY } from './domain/transactions.repository.interface'
import { TRANSACTIONS_CATEGORIZATION_REPOSITORY } from './domain/transactions-categorization.repository'
import { TransactionsController } from './infrastructure/transactions.controller'
import { UpdateTransactionUseCase } from './application/update-transaction.use-case'
import { TypeORMTransactionCategorizationRepository } from './infrastructure/typeorm-transactions-categorization.repository'
import TransactionsCategorizationSchema from './infrastructure/typeorm-transactions-categorization.schema'
import { ReconcileAccountTransactionsUseCase } from './application/reconcile-account-transactions.use-case'
import { CategoriesModule } from 'src/categories/categories.module'
import { DbModule } from 'src/db/db.module'
import TransactionGroupsSchema from './infrastructure/typeorm-transaction-groups.schema'
import { TRANSACTION_GROUPS_REPOSITORY } from './domain/transaction-groups.repository.interface'
import { TypeORMTransactionGroupsRepository } from './infrastructure/typeorm-transaction-groups.repository'
import { TransactionGroupsService } from './application/transaction-groups.service'
import { TransactionGroupsController } from './infrastructure/transaction-groups.controller'
import TaxEntriesSchema from './infrastructure/typeorm-tax-entries.schema'
import { TAX_ENTRIES_REPOSITORY } from './domain/tax-entries.repository.interface'
import { TypeORMTaxEntriesRepository } from './infrastructure/typeorm-tax-entries.repository'
import { TaxDetailsService } from './application/tax-details.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TransactionsSchema,
      TransactionsCategorizationSchema,
      TransactionGroupsSchema,
      TaxEntriesSchema,
    ]),
    CategoriesModule,
    DbModule,
  ],
  controllers: [TransactionsController, TransactionGroupsController],
  providers: [
    ReconcileAccountTransactionsUseCase,
    UpdateTransactionUseCase,
    TransactionGroupsService,
    TaxDetailsService,
    {
      provide: TAX_ENTRIES_REPOSITORY,
      useClass: TypeORMTaxEntriesRepository,
    },
    {
      provide: TRANSACTIONS_REPOSITORY,
      useClass: TypeORMTransactionsRepository,
    },
    {
      provide: TRANSACTIONS_CATEGORIZATION_REPOSITORY,
      useClass: TypeORMTransactionCategorizationRepository,
    },
    {
      provide: TRANSACTION_GROUPS_REPOSITORY,
      useClass: TypeORMTransactionGroupsRepository,
    },
  ],
  exports: [
    TRANSACTIONS_REPOSITORY,
    TRANSACTIONS_CATEGORIZATION_REPOSITORY,
    TRANSACTION_GROUPS_REPOSITORY,
    ReconcileAccountTransactionsUseCase,
    TransactionGroupsService,
    TAX_ENTRIES_REPOSITORY,
    TaxDetailsService,
  ],
})
export class TransactionsModule {}
