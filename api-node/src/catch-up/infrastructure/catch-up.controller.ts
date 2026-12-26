import { Controller, Get } from '@nestjs/common'
import { CatchUpService } from '../application/catch-up.service'

/** The review queue (uncategorized transactions and groups). */
@Controller('catch-up')
export class CatchUpController {
  constructor(private readonly service: CatchUpService) {}

  @Get('count')
  count() {
    return this.service.count()
  }
}
