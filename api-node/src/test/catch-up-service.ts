import { TestContext } from './test-context'
import { CatchUpService } from 'src/catch-up/application/catch-up.service'
import { TypeOrmCatchUpReadModel } from 'src/catch-up/infrastructure/typeorm-catch-up-read-model'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { TypeORMTransactionCategorizationRepository } from 'src/transactions/infrastructure/typeorm-transactions-categorization.repository'
import { TypeORMTransactionSuggestionsRepository } from 'src/catch-up/infrastructure/typeorm-transaction-suggestions.repository'
import { TransactionGroupsService } from 'src/transactions/application/transaction-groups.service'
import { TypeOrmUnitOfWork } from 'src/db/infrastructure/typeorm-unit-of-work'
import { taxDetailsServiceFor } from './services'

/** The service with real repositories (shared with the controller spec). */
export function catchUpServiceFor(ctx: TestContext): CatchUpService {
  const categories = new TypeORMCategoriesRepository(ctx.dataSource)
  const unitOfWork = new TypeOrmUnitOfWork(ctx.dataSource)
  return new CatchUpService(
    new TypeOrmCatchUpReadModel(ctx.dataSource),
    ctx.transactions,
    new TypeORMTransactionCategorizationRepository(ctx.dataSource),
    ctx.groups,
    categories,
    new TypeORMTransactionSuggestionsRepository(ctx.dataSource),
    new TransactionGroupsService(
      ctx.groups,
      ctx.transactions,
      categories,
      unitOfWork
    ),
    taxDetailsServiceFor(ctx),
    unitOfWork
  )
}
