import { Body, Controller, Get, Logger, Post, Query, Res } from '@nestjs/common'
import type { Response } from 'express'
import StartBankAuthUseCase from '../../auth/application/start-bank-auth.use-case'
import AuthorizeBankUseCase from '../../auth/application/authorize-bank.use-case'
import { env } from 'src/config/env'

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name)

  constructor(
    private readonly startBankAuthUseCase: StartBankAuthUseCase,
    private readonly authorizeBankUseCase: AuthorizeBankUseCase
  ) {}

  /** Body: { institutionId: bank name, country }. Returns { url } to open. */
  @Post('connect-account')
  async connectBankAccount(@Body() body: unknown) {
    return await this.startBankAuthUseCase.execute(body)
  }

  /** Where the bank sends the user back; always ends on the Accounts screen. */
  @Get('connect-account/callback')
  async connectBankAccountCallback(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') error: unknown,
    @Res() res: Response
  ) {
    const accounts = `${env.frontend.url.replace(/\/+$/, '')}/accounts`
    try {
      await this.authorizeBankUseCase.execute(code, state)
      return res.redirect(accounts)
    } catch (e) {
      this.logger.error(
        `Connecting a bank failed${typeof error === 'string' ? ` (bank: ${error})` : ''}: ${e instanceof Error ? e.message : String(e)}`
      )
      return res.redirect(`${accounts}?error=connect`)
    }
  }
}
