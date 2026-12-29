import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common'
import { CatchUpService } from '../application/catch-up.service'

/** The review queue (uncategorized transactions and groups). */
@Controller('catch-up')
export class CatchUpController {
  constructor(private readonly service: CatchUpService) {}

  @Get()
  list() {
    return this.service.list()
  }

  @Get('count')
  count() {
    return this.service.count()
  }

  @Get(':id/payback-candidates')
  paybackCandidates(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string
  ) {
    return this.service.paybackCandidates(id, { q, limit })
  }

  /** Body: { name, categoryId, paybackOf } with exactly one of the last two. */
  @Post(':id/resolve')
  @HttpCode(200)
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.service.resolve(id, body)
  }

  @Post(':id/undo')
  @HttpCode(200)
  undo(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.undo(id)
  }
}
