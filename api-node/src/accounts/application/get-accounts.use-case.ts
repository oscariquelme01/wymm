import { Injectable, Inject } from '@nestjs/common'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from '../domain/accounts.repository.interface'
import { AccountView, toAccountView } from './account-view'

@Injectable()
export class GetAccountsUseCase {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accountsRepository: AccountsRepository
  ) {}

  async execute(): Promise<AccountView[]> {
    const accounts = await this.accountsRepository.find()
    return accounts.map(toAccountView)
  }
}
