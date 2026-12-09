import { Controller, Get, Query } from '@nestjs/common'
import { AnalyticsService } from '../application/analytics.service'

/**
 * Income and spending computed by the rules in analytics/domain/units.ts.
 * Dates are inclusive YYYY-MM-DD; categoryId includes its subcategories.
 */
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('summary')
  summary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('categoryId') categoryId?: string
  ) {
    return this.analytics.summary({ startDate, endDate, categoryId })
  }

  @Get('timeseries')
  timeseries(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('interval') interval?: string,
    @Query('categoryId') categoryId?: string
  ) {
    return this.analytics.timeseries({
      startDate,
      endDate,
      interval,
      categoryId,
    })
  }
}
