import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql'
import { DataSource } from 'typeorm'
import { join } from 'node:path'
import { TypeORMAccountsRepository } from 'src/accounts/infrastructure/typeorm-accounts.repository'
import { TypeORMTransactionsRepository } from 'src/transactions/infrastructure/typeorm-transactions.repository'
import { TypeORMTransactionGroupsRepository } from 'src/transactions/infrastructure/typeorm-transaction-groups.repository'
import { Account } from 'src/accounts/domain/account.entity'
import { Transaction } from 'src/transactions/domain/transaction.entity'
import { DeepPartial } from 'src/db/domain/base.repository.interface'
import { Category } from 'src/categories/domain/category.entity'
import { RootCategoryKey } from 'src/categories/domain/root-categories'

export class TestContext {
  private container: StartedPostgreSqlContainer
  private _dataSource: DataSource

  readonly accounts: TypeORMAccountsRepository
  readonly transactions: TypeORMTransactionsRepository
  readonly groups: TypeORMTransactionGroupsRepository

  private constructor(
    container: StartedPostgreSqlContainer,
    dataSource: DataSource
  ) {
    this.container = container
    this._dataSource = dataSource
    this.accounts = new TypeORMAccountsRepository(dataSource)
    this.transactions = new TypeORMTransactionsRepository(dataSource)
    this.groups = new TypeORMTransactionGroupsRepository(dataSource)
  }

  get dataSource(): DataSource {
    return this._dataSource
  }

  static async create(): Promise<TestContext> {
    const container = await new PostgreSqlContainer('postgres:14').start()

    const dataSource = new DataSource({
      type: 'postgres',
      host: container.getHost(),
      port: container.getPort(),
      username: container.getUsername(),
      password: container.getPassword(),
      database: container.getDatabase(),
      // Same glob as production, so a new entity can't be left out.
      entities: [join(__dirname, '../**/*.schema.ts')],
      // Build the schema with the real migrations, exactly as production does.
      migrations: [join(__dirname, '../migrations/*.ts')],
    })

    await dataSource.initialize()
    await dataSource.runMigrations()

    return new TestContext(container, dataSource)
  }

  async destroy(): Promise<void> {
    await this._dataSource?.destroy()
    await this.container?.stop()
  }

  async clean(): Promise<void> {
    // TRUNCATE with CASCADE handles FK ordering for us
    await this._dataSource.query(
      `TRUNCATE "pushSubscriptions", "taxEntries", "transactionSuggestions", "transactionsCategorization", "transactionGroups", "transactions", "accounts", "sessions" CASCADE`
    )
    // The static roots come from the migration and stay; user categories go.
    await this._dataSource.query(
      `DELETE FROM "categories" WHERE "systemKey" IS NULL`
    )
  }

  /** Id of a static root seeded by the migration. */
  async rootId(systemKey: RootCategoryKey): Promise<string> {
    const root = await this._dataSource
      .getRepository<Category>('categories')
      .findOneByOrFail({ systemKey })
    return root.id!
  }

  /** A user category; defaults to a child of Food & Dining. */
  async seedCategory(
    overrides: Partial<Pick<Category, 'name' | 'parentId'>> = {}
  ): Promise<Category> {
    return this._dataSource.getRepository<Category>('categories').save({
      name: 'Test Category',
      parentId: overrides.parentId ?? (await this.rootId('food_dining')),
      ...overrides,
    })
  }

  async seedAccount(overrides: DeepPartial<Account> = {}): Promise<Account> {
    const repo = this._dataSource.getRepository<Account>('accounts')
    return repo.save({
      name: 'Test Account',
      currency: 'EUR',
      role: null,
      institution: 'Test Bank',
      balance: 1000,
      externalId: `ext-${Date.now()}-${Math.random()}`,
      iban: `DE${Date.now()}`,
      ...overrides,
    })
  }

  /** Rows the bank still reports (not missing), with categorization and group loaded. */
  presentTransactions(accountId?: string): Promise<Transaction[]> {
    const query = this._dataSource
      .getRepository<Transaction>('transactions')
      .createQueryBuilder('transaction')
      .leftJoinAndSelect(
        'transaction.transactionCategorization',
        'categorization'
      )
      .leftJoinAndSelect('categorization.category', 'category')
      .leftJoinAndSelect('transaction.group', 'group')
      .where('transaction.missingSince IS NULL')
    if (accountId) {
      query.andWhere('transaction.accountId = :accountId', { accountId })
    }
    return query.getMany()
  }

  async seedTransaction(
    accountId: string,
    overrides: DeepPartial<Transaction> = {}
  ): Promise<Transaction> {
    const repo = this._dataSource.getRepository<Transaction>('transactions')
    return repo.save({
      amount: -100,
      currency: 'EUR',
      date: new Date('2025-03-15'),
      description: 'Test transaction',
      entryReference: `ref-${Date.now()}-${Math.random()}`,
      bankStatus: 'BOOK',
      account: { id: accountId },
      ...overrides,
    })
  }
}
