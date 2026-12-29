import { Injectable, Inject } from '@nestjs/common'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from '../domain/accounts.repository.interface'
import { AccountView, toAccountView } from './account-view'
import { TaxDetailsService } from 'src/transactions/application/tax-details.service'

@Injectable()
export class GetAccountsUseCase {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accountsRepository: AccountsRepository,
    private readonly taxDetails: TaxDetailsService
  ) {}

  async execute(): Promise<AccountView[]> {
    const accounts = await this.accountsRepository.find()
    const reserves = await this.taxDetails.reserves()
    return accounts.map((account) => toAccountView(account, reserves))
  }
}
