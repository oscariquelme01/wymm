import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { CatchUpController } from './infrastructure/catch-up.controller'
import { CatchUpService } from './application/catch-up.service'
import { CATCH_UP_READ_MODEL } from './domain/catch-up-read-model.interface'
import { TypeOrmCatchUpReadModel } from './infrastructure/typeorm-catch-up-read-model'
import { TransactionsModule } from 'src/transactions/transactions.module'
import { CategoriesModule } from 'src/categories/categories.module'
import { DbModule } from 'src/db/db.module'
import TransactionSuggestionsSchema from './infrastructure/typeorm-transaction-suggestions.schema'
import { TRANSACTION_SUGGESTIONS_REPOSITORY } from './domain/transaction-suggestions.repository.interface'
import { TypeORMTransactionSuggestionsRepository } from './infrastructure/typeorm-transaction-suggestions.repository'
import { TRANSACTION_SUGGESTER } from './domain/transaction-suggester.interface'
import { AnthropicTransactionSuggester } from './infrastructure/anthropic-transaction-suggester.adapter'
import { SuggestTransactionsUseCase } from './application/suggest-transactions.use-case'

@Module({
  imports: [
    TypeOrmModule.forFeature([TransactionSuggestionsSchema]),
    TransactionsModule,
    CategoriesModule,
    DbModule,
  ],
  controllers: [CatchUpController],
  providers: [
    CatchUpService,
    SuggestTransactionsUseCase,
    { provide: CATCH_UP_READ_MODEL, useClass: TypeOrmCatchUpReadModel },
    {
      provide: TRANSACTION_SUGGESTIONS_REPOSITORY,
      useClass: TypeORMTransactionSuggestionsRepository,
    },
    { provide: TRANSACTION_SUGGESTER, useClass: AnthropicTransactionSuggester },
  ],
  exports: [SuggestTransactionsUseCase, CatchUpService],
})
export class CatchUpModule {}
