import { Injectable, Inject, Logger, BadRequestException } from '@nestjs/common'
import {
  BANKING_PROVIDER,
  type IBankingProvider,
} from 'src/banking/domain/IBanking-provider.interface'
import { parseCountry } from 'src/banking/domain/country'
import { PendingAuthStates } from './pending-auth-states'

@Injectable()
export default class StartBankAuthUseCase {
  private readonly logger = new Logger(StartBankAuthUseCase.name)

  constructor(
    @Inject(BANKING_PROVIDER)
    private readonly bankingProvider: IBankingProvider,
    private readonly pendingStates: PendingAuthStates
  ) {}

  /** Body: { institutionId: bank name, country: ISO 3166 alpha-2 }. */
  async execute(body: unknown): Promise<{ url: string }> {
    const { institutionId, country } = (body ?? {}) as Record<string, unknown>
    if (typeof institutionId !== 'string' || !institutionId.trim()) {
      throw new BadRequestException('institutionId must be the bank name')
    }
    const code = parseCountry(country)
    if (!code) {
      throw new BadRequestException(
        'country must be a 2-letter country code, like ES'
      )
    }

    this.logger.log(`Connecting bank ${institutionId.trim()} (${code})`)
    const url = await this.bankingProvider.startBankAuth(
      institutionId.trim(),
      code,
      this.pendingStates.create()
    )
    return { url }
  }
}
