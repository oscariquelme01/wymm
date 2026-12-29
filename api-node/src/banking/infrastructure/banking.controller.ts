import { Controller, Get, Param, Query } from '@nestjs/common'
import ListBanksUseCase from '../application/list-banks.use-case'
import GetSessionDataUseCase from '../application/get-session-data.use-case'

@Controller('banking')
export class BankingController {
  constructor(
    private readonly listBanksUseCase: ListBanksUseCase,
    private readonly getSessionDataUseCase: GetSessionDataUseCase
  ) {}

  /** ?country=ES (required) */
  @Get('list-banks')
  async listBanks(@Query('country') country?: string) {
    return await this.listBanksUseCase.execute(country)
  }

  @Get('session/:sessionId')
  async getSessionData(@Param('sessionId') sessionId: string) {
    return await this.getSessionDataUseCase.execute(sessionId)
  }
}
