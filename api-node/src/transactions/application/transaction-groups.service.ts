import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from '../domain/transactions.repository.interface'
import {
  TRANSACTION_GROUPS_REPOSITORY,
  type TransactionGroupsRepository,
} from '../domain/transaction-groups.repository.interface'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from 'src/db/domain/unit-of-work.interface'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'
import {
  effectiveAnchor,
  TransactionGroup,
  TransactionGroupSource,
} from '../domain/transaction-group.entity'
import { Transaction } from '../domain/transaction.entity'

export type GroupView = {
  id: string
  name: string | null
  categoryId: string | null
  /** The effective main transaction (chosen, or the default). */
  anchorTransactionId: string | null
  /** Whether the main transaction was picked explicitly. */
  anchorIsExplicit: boolean
  source: TransactionGroupSource
  transactionIds: string[]
  /** Signed sum of the members still reported by the bank. */
  total: number
}

export type CreateGroupInput = {
  transactionIds?: unknown
  name?: unknown
  categoryId?: unknown
  anchorTransactionId?: unknown
}

export type UpdateGroupInput = {
  name?: unknown
  /** A category id, or null for unreviewed. */
  categoryId?: unknown
  /** A member id, or null for the default (largest amount). */
  anchorTransactionId?: unknown
  addTransactionIds?: unknown
  removeTransactionIds?: unknown
}

/**
 * Groups link transactions that belong together. A transaction is in at most
 * one group; a group has at least 2 transactions (it's dissolved otherwise).
 */
@Injectable()
export class TransactionGroupsService {
  constructor(
    @Inject(TRANSACTION_GROUPS_REPOSITORY)
    private readonly groups: TransactionGroupsRepository,
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactions: TransactionsRepository,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categories: CategoriesRepository,
    @Inject(UNIT_OF_WORK)
    private readonly unitOfWork: UnitOfWork
  ) {}

  async create(
    input: CreateGroupInput,
    source: TransactionGroupSource = 'user'
  ): Promise<GroupView> {
    const ids = this.parseIds(input.transactionIds, 'transactionIds')
    if (ids.length < 2) {
      throw new BadRequestException('A group needs at least 2 transactions')
    }
    const name = this.parseName(input.name)
    const categoryId = await this.parseCategory(input.categoryId)
    const anchorId = this.parseAnchor(input.anchorTransactionId, ids)

    return this.unitOfWork.run(async () => {
      const members = await this.loadMembers(ids)
      const grouped = members.filter((member) => member.groupId)
      if (grouped.length) {
        throw new ConflictException(
          `Already in a group: ${grouped.map((member) => member.id).join(', ')}`
        )
      }
      const group = await this.groups.save({
        name: name ?? null,
        categoryId: categoryId ?? null,
        anchorTransactionId: anchorId ?? null,
        source,
      })
      await this.transactions.setGroup(ids, group.id!)
      return this.findOne(group.id!)
    })
  }

  async findOne(id: string): Promise<GroupView> {
    const group = await this.getOrFail(id)
    const members = await this.transactions.findBy({ groupId: id })
    return toView(group, members)
  }

  async update(id: string, input: UpdateGroupInput): Promise<GroupView> {
    return this.unitOfWork.run(async () => {
      const group = await this.getOrFail(id)
      const add =
        input.addTransactionIds === undefined
          ? []
          : this.parseIds(input.addTransactionIds, 'addTransactionIds')
      const remove =
        input.removeTransactionIds === undefined
          ? []
          : this.parseIds(input.removeTransactionIds, 'removeTransactionIds')

      const current = (await this.transactions.findBy({ groupId: id })).map(
        (member) => member.id!
      )
      const notMembers = remove.filter((tid) => !current.includes(tid))
      if (notMembers.length) {
        throw new BadRequestException(
          `Not in this group: ${notMembers.join(', ')}`
        )
      }
      if (add.length) {
        const newcomers = await this.loadMembers(add)
        const taken = newcomers.filter(
          (member) => member.groupId && member.groupId !== id
        )
        if (taken.length) {
          throw new ConflictException(
            `Already in another group: ${taken.map((m) => m.id).join(', ')}`
          )
        }
      }
      const next = [
        ...new Set([...current, ...add].filter((tid) => !remove.includes(tid))),
      ]
      if (next.length < 2) {
        throw new BadRequestException(
          'A group needs at least 2 transactions; delete the group instead'
        )
      }

      const changes: Partial<TransactionGroup> = {}
      if (input.name !== undefined) changes.name = this.parseName(input.name)
      if (input.categoryId !== undefined) {
        changes.categoryId = await this.parseCategory(input.categoryId)
      }
      if (input.anchorTransactionId !== undefined) {
        changes.anchorTransactionId = this.parseAnchor(
          input.anchorTransactionId,
          next
        )
      } else if (
        group.anchorTransactionId &&
        remove.includes(group.anchorTransactionId)
      ) {
        changes.anchorTransactionId = null // back to the default
      }

      await this.transactions.setGroup(remove, null)
      await this.transactions.setGroup(add, id)
      if (Object.keys(changes).length) await this.groups.update({ id }, changes)
      return this.findOne(id)
    })
  }

  /** Dissolves the group: members go back to their own categories. */
  async remove(id: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.getOrFail(id)
      const members = await this.transactions.findBy({ groupId: id })
      await this.transactions.setGroup(
        members.map((member) => member.id!),
        null
      )
      await this.groups.delete({ id })
    })
  }

  private async getOrFail(id: string): Promise<TransactionGroup> {
    const group = await this.groups.findOneBy({ id })
    if (!group) throw new EntityNotFoundException('Group', id)
    return group
  }

  private async loadMembers(ids: string[]): Promise<Transaction[]> {
    const rows = await this.transactions.findByIds(ids)
    const missing = ids.filter((id) => !rows.some((row) => row.id === id))
    if (missing.length) {
      throw new EntityNotFoundException('Transaction', missing.join(', '))
    }
    return rows
  }

  private parseIds(value: unknown, field: string): string[] {
    if (
      !Array.isArray(value) ||
      !value.every((id): id is string => typeof id === 'string' && !!id)
    ) {
      throw new BadRequestException(`${field} must be an array of ids`)
    }
    return [...new Set(value)]
  }

  private parseName(value: unknown): string | null {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string') {
      throw new BadRequestException('name must be a string or null')
    }
    return value.trim() || null
  }

  private async parseCategory(value: unknown): Promise<string | null> {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string') {
      throw new BadRequestException('categoryId must be a category id or null')
    }
    if (!(await this.categories.findOneBy({ id: value }))) {
      throw new EntityNotFoundException('Category', value)
    }
    return value
  }

  private parseAnchor(value: unknown, memberIds: string[]): string | null {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string' || !memberIds.includes(value)) {
      throw new BadRequestException(
        'anchorTransactionId must be one of the group transactions, or null'
      )
    }
    return value
  }
}

function toView(group: TransactionGroup, members: Transaction[]): GroupView {
  const counted = members.filter((member) => !member.missingSince)
  const anchor = effectiveAnchor(group.anchorTransactionId, members)
  return {
    id: group.id!,
    name: group.name,
    categoryId: group.categoryId,
    anchorTransactionId: anchor?.id ?? null,
    anchorIsExplicit:
      !!group.anchorTransactionId &&
      members.some((member) => member.id === group.anchorTransactionId),
    source: group.source,
    transactionIds: members.map((member) => member.id!).sort(),
    total:
      Math.round(
        counted.reduce((sum, member) => sum + member.amount, 0) * 100
      ) / 100,
  }
}
