import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common'
import { ActivityService } from '../application/activity.service'

/** The Activity screen's list (edits go through /transactions and /groups). */
@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  /** ?from&to (YYYY-MM-DD), type=in|out, minAmount, maxAmount, unreviewed=true */
  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.service.list(query)
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id)
  }
}
