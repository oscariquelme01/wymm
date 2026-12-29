import { Module } from '@nestjs/common'
import { TreasuryController } from './infrastructure/treasury.controller'
import { TreasuryService } from './application/treasury.service'
import { TransactionsModule } from 'src/transactions/transactions.module'
import { AccountsModule } from 'src/accounts/accounts.module'
import { AnalyticsModule } from 'src/analytics/analytics.module'
import { CategoriesModule } from 'src/categories/categories.module'

@Module({
  imports: [
    TransactionsModule,
    AccountsModule,
    AnalyticsModule,
    CategoriesModule,
  ],
  controllers: [TreasuryController],
  providers: [TreasuryService],
})
export class TreasuryModule {}
