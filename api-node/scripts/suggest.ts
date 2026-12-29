/**
 * Fills LLM suggestions (name + category) for every unreviewed transaction
 * that has none, e.g. after the fresh-database import. Sync does this by
 * itself for new rows. Needs ANTHROPIC_API_KEY; does nothing without it.
 *
 * Usage (from api-node/):
 *   npm run suggest                      (env/.env.local)
 *   npx env-cmd -f ../env/.env.<env> -- ts-node -r tsconfig-paths/register scripts/suggest.ts
 */
import { NestFactory } from '@nestjs/core'
import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DATABASE_CONFIG } from 'src/db/infrastructure/typeorm-config'
import { CatchUpModule } from 'src/catch-up/catch-up.module'
import { SuggestTransactionsUseCase } from 'src/catch-up/application/suggest-transactions.use-case'

// No ScheduleModule: a one-off process must never start the sync cron.
@Module({ imports: [TypeOrmModule.forRoot(DATABASE_CONFIG), CatchUpModule] })
class SuggestModule {}

async function main() {
  const app = await NestFactory.createApplicationContext(SuggestModule, {
    logger: ['log', 'error', 'warn'],
  })
  try {
    const stored = await app.get(SuggestTransactionsUseCase).execute()
    console.log(`Stored ${stored} suggestion(s).`)
  } finally {
    await app.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
