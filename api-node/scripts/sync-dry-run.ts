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

const line = (f: BankFields) =>
  `${f.date} ${f.direction === 'DBIT' ? '-' : '+'}${f.amount.toFixed(2)} ${f.currency} ${f.bankStatus}${f.entryReference ? '' : ' (no id)'} | ${f.description.slice(0, 60)}`

// No ScheduleModule: a diagnostic process must never start the sync cron.
@Module({ imports: [TypeOrmModule.forRoot(DATABASE_CONFIG), AccountsModule] })
class DryRunModule {}

async function main() {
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

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
