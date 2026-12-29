import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common'
import {
  BANKING_PROVIDER,
  type IBankingProvider,
} from '../../banking/domain/IBanking-provider.interface'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from 'src/accounts/domain/accounts.repository.interface'
import {
  SESSIONS_REPOSITORY,
  type SessionsRepository,
} from 'src/sessions/domain/sessions.repository.interface'
import { PendingAuthStates } from './pending-auth-states'

/**
 * The bank redirected back: turns the code into a session and stores its
 * accounts. A reconnected account is found again by its IBAN, or (without
 * one) by Enable Banking's identification hash: both stay the same across
 * consents, unlike the account uid (`externalId`), which changes with every
 * session. Reconnecting updates the bank ids, never the user-facing name.
 */
@Injectable()
export default class AuthorizeBankUseCase {
  private readonly logger = new Logger(AuthorizeBankUseCase.name)

  constructor(
    @Inject(BANKING_PROVIDER)
    private readonly bankingProvider: IBankingProvider,
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accountsRepository: AccountsRepository,
    @Inject(SESSIONS_REPOSITORY)
    private readonly sessionsRepository: SessionsRepository,
    private readonly pendingStates: PendingAuthStates
  ) {}

  async execute(code: unknown, state: unknown): Promise<void> {
    if (!this.pendingStates.consume(state)) {
      throw new BadRequestException('Unknown or expired state')
    }
    if (typeof code !== 'string' || !code) {
      throw new BadRequestException('The bank sent no authorization code')
    }

    const sessionData = await this.bankingProvider.authorizeSession(code)
    const session = await this.sessionsRepository.save({
      sessionId: sessionData.sessionId,
      expiresAt: sessionData.validUntil,
    })

    for (const accountData of sessionData.accountsData) {
      const existing = await this.accountsRepository.findOneBy(
        accountData.iban
          ? { iban: accountData.iban }
          : { identificationHash: accountData.identificationHash }
      )
      const bankIds = {
        externalId: accountData.id,
        iban: accountData.iban,
        identificationHash: accountData.identificationHash,
        institution: accountData.institution,
        session: { id: session.id },
      }
      if (existing) {
        this.logger.log(`Reconnected account ${existing.id}`)
        await this.accountsRepository.update({ id: existing.id }, bankIds)
      } else {
        await this.accountsRepository.save({
          ...bankIds,
          name: accountData.name || accountData.institution,
          currency: 'EUR',
          balance: 0,
          role: null, // assigned by the user (PATCH /accounts/:id)
        })
        this.logger.log(`Connected new account at ${accountData.institution}`)
      }
    }
  }
}
