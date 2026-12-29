import { TestContext } from './test-context'
import { TaxDetailsService } from 'src/transactions/application/tax-details.service'
import { TypeORMTaxEntriesRepository } from 'src/transactions/infrastructure/typeorm-tax-entries.repository'
import { TypeOrmUnitOfWork } from 'src/db/infrastructure/typeorm-unit-of-work'
import { UpdateTransactionUseCase } from 'src/transactions/application/update-transaction.use-case'
import { TypeORMTransactionCategorizationRepository } from 'src/transactions/infrastructure/typeorm-transactions-categorization.repository'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'

/** Services wired with real repositories, for specs. */

export function taxDetailsServiceFor(ctx: TestContext): TaxDetailsService {
  return new TaxDetailsService(
    ctx.transactions,
    new TypeORMTaxEntriesRepository(ctx.dataSource),
    new TypeOrmUnitOfWork(ctx.dataSource)
  )
}

export function updateTransactionUseCaseFor(
  ctx: TestContext
): UpdateTransactionUseCase {
  return new UpdateTransactionUseCase(
    ctx.transactions,
    new TypeORMTransactionCategorizationRepository(ctx.dataSource),
    new TypeORMCategoriesRepository(ctx.dataSource),
    taxDetailsServiceFor(ctx),
    new TypeOrmUnitOfWork(ctx.dataSource)
  )
}
