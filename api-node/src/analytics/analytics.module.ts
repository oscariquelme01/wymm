import { Module } from '@nestjs/common'
import { CategoriesModule } from 'src/categories/categories.module'
import { AnalyticsController } from './infrastructure/analytics.controller'
import { AnalyticsService } from './application/analytics.service'
import { ANALYTICS_READ_MODEL } from './domain/analytics-read-model.interface'
import { TypeOrmAnalyticsReadModel } from './infrastructure/typeorm-analytics-read-model'

@Module({
  imports: [CategoriesModule],
  controllers: [AnalyticsController],
  providers: [
    AnalyticsService,
    { provide: ANALYTICS_READ_MODEL, useClass: TypeOrmAnalyticsReadModel },
  ],
  exports: [ANALYTICS_READ_MODEL],
})
export class AnalyticsModule {}
