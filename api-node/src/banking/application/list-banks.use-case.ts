import { Injectable, Inject, BadRequestException } from '@nestjs/common'
import {
  BANKING_PROVIDER,
  type IBankingProvider,
} from '../domain/IBanking-provider.interface'
import { parseCountry } from '../domain/country'

@Injectable()
export default class ListBanksUseCase {
  constructor(
    @Inject(BANKING_PROVIDER)
    private readonly bankingProvider: IBankingProvider
  ) {}

  /** @param country ISO 3166 alpha-2 (any case). */
  async execute(country: unknown) {
    const code = parseCountry(country)
    if (!code) {
      throw new BadRequestException(
        'country must be a 2-letter country code, like ES'
      )
    }
    return await this.bankingProvider.listAvailableBanks(code)
  }
}
