import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
} from '@nestjs/common'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from '../domain/accounts.repository.interface'
import { Account, ACCOUNT_ROLES, AccountRole } from '../domain/account.entity'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'
import { AccountView, toAccountView } from './account-view'
import { TaxDetailsService } from 'src/transactions/application/tax-details.service'

export type UpdateAccountInput = { name?: unknown; role?: unknown }

const EDITABLE_FIELDS = ['name', 'role']

/**
 * Only the name and the role are editable: everything else comes from the
 * bank. At most one account can be the treasury.
 */
@Injectable()
export class UpdateAccountUseCase {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accountsRepository: AccountsRepository,
    private readonly taxDetails: TaxDetailsService
  ) {}

  async execute(id: string, input: UpdateAccountInput): Promise<AccountView> {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      throw new BadRequestException('The body must be a JSON object')
    }
    const unknown = Object.keys(input).filter(
      (key) => !EDITABLE_FIELDS.includes(key)
    )
    if (unknown.length) {
      throw new BadRequestException(
        `Only ${EDITABLE_FIELDS.join(' and ')} can be changed (got ${unknown.join(', ')})`
      )
    }
    const account = await this.getOrFail(id)

    const changes: Partial<Pick<Account, 'name' | 'role'>> = {}
    if (input.name !== undefined) changes.name = this.parseName(input.name)
    if (input.role !== undefined) {
      changes.role = this.parseRole(input.role)
      if (changes.role === 'treasury') await this.assertNoOtherTreasury(id)
    }

    if (Object.keys(changes).length) {
      await this.accountsRepository.update({ id }, changes)
    }
    return toAccountView(
      { ...account, ...changes },
      await this.taxDetails.reserves()
    )
  }

  private async getOrFail(id: string): Promise<Account> {
    const account = await this.accountsRepository.findOneBy({ id })
    if (!account) throw new EntityNotFoundException('Account', id)
    return account
  }

  private async assertNoOtherTreasury(id: string) {
    const current = await this.accountsRepository.findOneBy({
      role: 'treasury',
    })
    if (current && current.id !== id) {
      throw new ConflictException(
        `"${current.name}" is already the treasury account: change its role first`
      )
    }
  }

  private parseName(name: unknown): string {
    if (typeof name !== 'string' || !name.trim()) {
      throw new BadRequestException('name must be a non-empty string')
    }
    return name.trim()
  }

  private parseRole(role: unknown): AccountRole | null {
    if (role === null) return null
    if (!ACCOUNT_ROLES.includes(role as AccountRole)) {
      throw new BadRequestException(
        `role must be one of ${ACCOUNT_ROLES.join(', ')}, or null`
      )
    }
    return role as AccountRole
  }
}
