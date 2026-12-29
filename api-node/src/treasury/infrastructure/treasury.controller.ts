import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common'
import { TreasuryService } from '../application/treasury.service'

/** The Treasury account, its VAT and IRPF reserves, and this year's taxes. */
@Controller('treasury')
export class TreasuryController {
  constructor(private readonly service: TreasuryService) {}

  @Get()
  get() {
    return this.service.get()
  }

  /** ?limit=20&before=<entry id>: reserve movements, newest first. */
  @Get('entries')
  entries(@Query('limit') limit?: string, @Query('before') before?: string) {
    return this.service.listEntries({ limit, before })
  }

  /** Moves a reserve by hand. Answers GET /treasury. */
  @Post('adjustments')
  @HttpCode(200)
  adjust(@Body() body: unknown) {
    return this.service.adjust(body)
  }
}
