import { PostgreSqlContainer } from '@testcontainers/postgresql'
import { DataSource } from 'typeorm'
import { join } from 'node:path'

it('migrates existing rows without changing their IDs and supports down/up', async () => {
  const container = await new PostgreSqlContainer('postgres:14').start()
  const db = new DataSource({
    type: 'postgres',
    host: container.getHost(),
    port: container.getPort(),
    username: container.getUsername(),
    password: container.getPassword(),
    database: container.getDatabase(),
    migrations: [join(__dirname, '../migrations/*.ts')],
  })
  try {
    await db.initialize()
    await db.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"')
    const migrations = [...db.migrations]
    db.migrations.splice(
      0,
      db.migrations.length,
      ...migrations.filter(
        (migration) => migration.name !== 'ReconcilingSync1796750706961'
      )
    )
    await db.runMigrations()
    const [account] = await db.query<Array<{ id: string }>>(
      `INSERT INTO accounts (name, currency, type, institution, balance, "externalId", iban)
       VALUES ('Test', 'EUR', 'needs', 'Test', 100, 'account', 'test-iban') RETURNING id`
    )
    const [transaction] = await db.query<Array<{ id: string }>>(
      `INSERT INTO transactions (amount, currency, date, type, description, "externalId", "accountId")
       VALUES (10, 'EUR', '2026-12-07', 'EXPENSE', 'Coffee', 'bank-ref', $1) RETURNING id`,
      [account.id]
    )
    db.migrations.splice(0, db.migrations.length, ...migrations)
    await db.runMigrations()
    const [row] = await db.query<
      Array<{ id: string; entryReference: string; bankStatus: string }>
    >('SELECT id, "entryReference", "bankStatus" FROM transactions')
    expect(row).toEqual({
      id: transaction.id,
      entryReference: 'bank-ref',
      bankStatus: 'BOOK',
    })
    await db.undoLastMigration()
    const [restored] = await db.query<Array<{ externalId: string }>>(
      'SELECT "externalId" FROM transactions'
    )
    expect(restored.externalId).toBe('bank-ref')
    await db.runMigrations()
  } finally {
    if (db.isInitialized) await db.destroy()
    await container.stop()
  }
}, 120_000)
