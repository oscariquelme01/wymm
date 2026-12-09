/**
 * Fetches and computes a reconciliation plan without database writes.
 *
 * Still makes real bank requests (one or more per account), which count
 * towards each bank's ~4 background requests/day. Skips transfer detection
 * and balances.
 *
 * Usage (from api-node/), optionally for a single account:
 *   npx env-cmd -f ../env/.env.<env> -- ts-node -r tsconfig-paths/register scripts/sync-dry-run.ts [accountId]
 */
import { NestFactory } from '@nestjs/core'
import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DATABASE_CONFIG } from 'src/db/infrastructure/typeorm-config'
import { AccountsModule } from 'src/accounts/accounts.module'
import SyncAccountsUseCase from 'src/accounts/application/sync-accounts.use-case'
import { BankFields } from 'src/transactions/domain/reconciliation/bank-fields'
import { Client } from 'pg'
import { env } from 'src/config/env'
import { EnableBankingBankingProviderAdapter } from 'src/banking/infrastructure/enable-banking-banking-provider.adapter'
import {
  reconcile,
  StoredRow,
} from 'src/transactions/domain/reconciliation/reconcile'
import { toIsoDate } from 'src/transactions/domain/reconciliation/dates'

const line = (f: BankFields) =>
  `${f.date} ${f.direction === 'DBIT' ? '-' : '+'}${f.amount.toFixed(2)} ${f.currency} ${f.bankStatus}${f.entryReference ? '' : ' (no id)'} | ${f.description.slice(0, 60)}`

// No ScheduleModule: a diagnostic process must never start the sync cron.
@Module({ imports: [TypeOrmModule.forRoot(DATABASE_CONFIG), AccountsModule] })
class DryRunModule {}

async function main() {
  if (process.argv.includes('--legacy')) return legacyDryRun()
  const app = await NestFactory.createApplicationContext(DryRunModule, {
    logger: ['error', 'warn'],
  })
  try {
    const sync = app.get(SyncAccountsUseCase, { strict: false })
    const result = await sync.execute({
      dryRun: true,
      accountId: process.argv[2],
    })

    for (const report of result.accounts) {
      const { plan, ...counts } = report
      console.log(`\n== ${report.accountName} (${report.accountId})`)
      console.log(JSON.stringify(counts, null, 2))
      if (!plan) continue

      if (plan.inserts.length)
        console.log(`\n  would INSERT ${plan.inserts.length}:`)
      for (const f of plan.inserts) console.log(`    ${line(f)}`)

      // entry_reference updates on old rows are the one-off backfill: summarize, don't list.
      const interesting = plan.updates.filter(
        (u) => u.reason !== 'entry_reference'
      )
      if (interesting.length)
        console.log(
          `\n  would UPDATE (fallback matches) ${interesting.length}:`
        )
      for (const u of interesting)
        console.log(`    [${u.reason}] row ${u.id} <- ${line(u.fields)}`)

      if (plan.markMissing.length)
        console.log(`\n  would MARK MISSING: ${plan.markMissing.join(', ')}`)
      if (plan.deletes.length)
        console.log(`\n  would DELETE: ${plan.deletes.join(', ')}`)
      for (const w of plan.warnings) console.log(`  WARNING: ${w}`)
    }
    for (const error of result.errors) console.log(`\nERROR: ${error}`)
    if (result.errors.length) process.exitCode = 1
    console.log('\nDry run: nothing was written.')
  } finally {
    await app.close()
  }
}

/**
 * Preview against the pre-migration database. SELECT-only connection, no Nest
 * application/scheduler and no schema changes. The legacy externalId maps to
 * entryReference as in the migration. Restrict this diagnostic to 14 days.
 */
async function legacyDryRun() {
  const db = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.username,
    password: env.db.password,
    database: env.db.name,
    options: '-c default_transaction_read_only=on',
  })
  await db.connect()
  try {
    const bank = new EnableBankingBankingProviderAdapter()
    const now = new Date()
    const from = new Date(now.getTime() - 14 * 86400000)
    const accounts = await db.query<{ id: string; externalId: string }>(
      'SELECT id, "externalId" FROM accounts WHERE "deletedAt" IS NULL ORDER BY id'
    )
    for (const account of accounts.rows) {
      try {
        const incoming = await bank.getTransactions(account.externalId, {
          from,
        })
        const stored = await db.query<StoredRow>(
          `SELECT id, "externalId" AS "entryReference", 'BOOK' AS "bankStatus",
             NULL AS fingerprint, amount::float8 AS amount, currency,
             to_char(date, 'YYYY-MM-DD') AS date,
             to_char(date, 'YYYY-MM-DD') AS "bookingDate",
             NULL AS "valueDate", NULL AS "transactionDate",
             "creditorName", "debtorName", NULL AS "missingSince", "createdAt"
           FROM transactions WHERE "accountId" = $1 AND "deletedAt" IS NULL`,
          [account.id]
        )
        const plan = reconcile(stored.rows, incoming, {
          now,
          windowStart: toIsoDate(from),
        })
        console.log(
          JSON.stringify(
            {
              accountId: account.id,
              fetched: incoming.length,
              stored: stored.rowCount,
              inserts: plan.inserts.length,
              updates: plan.updates.length,
              markMissing: plan.markMissing.length,
              deletes: plan.deletes.length,
              idlessInserts: plan.inserts.filter((row) => !row.entryReference)
                .length,
              warnings: plan.warnings,
            },
            null,
            2
          )
        )
      } catch (error) {
        console.error(
          `Account ${account.id}: ${error instanceof Error ? error.message : String(error)}`
        )
        process.exitCode = 1
      }
    }
    console.log(
      'Legacy preview complete: SELECT-only database access; no schema or data changes.'
    )
  } finally {
    await db.end()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
