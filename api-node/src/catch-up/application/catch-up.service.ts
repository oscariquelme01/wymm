import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import {
  CATCH_UP_READ_MODEL,
  type CatchUpReadModel,
} from '../domain/catch-up-read-model.interface'
import {
  CatchUpItem,
  PaybackCandidate,
  parseResolveInput,
  planUndo,
  ResolveInput,
} from '../domain/catch-up-item'
import {
  TRANSACTION_SUGGESTIONS_REPOSITORY,
  type TransactionSuggestionsRepository,
} from '../domain/transaction-suggestions.repository.interface'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from 'src/transactions/domain/transactions.repository.interface'
import {
  TRANSACTIONS_CATEGORIZATION_REPOSITORY,
  type TransactionsCategorizationRepository,
} from 'src/transactions/domain/transactions-categorization.repository'
import {
  TRANSACTION_GROUPS_REPOSITORY,
  type TransactionGroupsRepository,
} from 'src/transactions/domain/transaction-groups.repository.interface'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from 'src/db/domain/unit-of-work.interface'
import { TransactionGroupsService } from 'src/transactions/application/transaction-groups.service'
import { TaxDetailsService } from 'src/transactions/application/tax-details.service'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'

export type CatchUpCount = { count: number }
export type CatchUpLeft = { left: number }

export const DEFAULT_CANDIDATES_LIMIT = 5
export const MAX_CANDIDATES_LIMIT = 20

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The review queue: list it, resolve an item (name + category, or "this pays
 * back that expense"), and undo a resolution.
 */
@Injectable()
export class CatchUpService {
  constructor(
    @Inject(CATCH_UP_READ_MODEL)
    private readonly readModel: CatchUpReadModel,
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactions: TransactionsRepository,
    @Inject(TRANSACTIONS_CATEGORIZATION_REPOSITORY)
    private readonly categorizations: TransactionsCategorizationRepository,
    @Inject(TRANSACTION_GROUPS_REPOSITORY)
    private readonly groups: TransactionGroupsRepository,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categories: CategoriesRepository,
    @Inject(TRANSACTION_SUGGESTIONS_REPOSITORY)
    private readonly suggestions: TransactionSuggestionsRepository,
    private readonly groupsService: TransactionGroupsService,
    private readonly taxDetails: TaxDetailsService,
    @Inject(UNIT_OF_WORK)
    private readonly unitOfWork: UnitOfWork
  ) {}

  async count(): Promise<CatchUpCount> {
    return { count: await this.readModel.countItems() }
  }

  async list(): Promise<{ items: CatchUpItem[] }> {
    return { items: await this.readModel.findItems() }
  }

  async paybackCandidates(
    id: string,
    options: { q?: string; limit?: string }
  ): Promise<PaybackCandidate[]> {
    const limit =
      options.limit === undefined || options.limit === ''
        ? DEFAULT_CANDIDATES_LIMIT
        : Number(options.limit)
    if (!Number.isInteger(limit) || limit < 1) {
      throw new BadRequestException('limit must be a positive integer')
    }
    this.assertCanPayBack(await this.getItem(id))
    return this.readModel.findPaybackCandidates({
      excludeId: id,
      q: options.q?.trim() || undefined,
      limit: Math.min(limit, MAX_CANDIDATES_LIMIT),
    })
  }

  async resolve(id: string, body: unknown): Promise<CatchUpLeft> {
    const parsed = parseResolveInput(body)
    if ('error' in parsed) throw new BadRequestException(parsed.error)
    const input = parsed.input

    return this.unitOfWork.run(async () => {
      const item = await this.getItem(id)
      if (input.categoryId) {
        await this.applyCategory(item, input.categoryId, input.name)
      } else {
        await this.applyPayback(item, input)
      }
      if (item.kind === 'transaction') {
        await this.taxDetails.apply(item.id, input.tax)
        await this.suggestions.delete({ transactionId: item.id })
      } else if (Object.values(input.tax).some((part) => part !== null)) {
        throw new BadRequestException(
          'Tax details apply to a transaction, not a group'
        )
      }
      return { left: await this.readModel.countItems() }
    })
  }

  async undo(id: string): Promise<CatchUpLeft> {
    return this.unitOfWork.run(async () => {
      const group = await this.groups.findOneBy({ id })
      const transaction = group
        ? null
        : await this.transactions.findOneBy({ id })
      const transactionGroup = transaction?.groupId
        ? await this.groups.findOneBy({ id: transaction.groupId })
        : null
      const action = group
        ? planUndo({ kind: 'group', categoryId: group.categoryId }, id)
        : transaction
          ? planUndo(
              {
                kind: 'transaction',
                categorized: !!(await this.categorizations.countBy({
                  transaction: { id },
                })),
                group: transactionGroup,
              },
              id
            )
          : null
      if (!action) throw new EntityNotFoundException('Resolved item', id)

      switch (action) {
        case 'reopen-group':
          await this.groups.update({ id }, { categoryId: null, name: null })
          break
        case 'uncategorize':
          await this.categorizations.delete({ transaction: { id } })
          await this.transactions.update({ id }, { name: null })
          await this.taxDetails.clear(id)
          break
        case 'leave-group':
          await this.transactions.setGroup([id], null)
          await this.groups.dissolveUndersized()
          await this.transactions.update({ id }, { name: null })
          await this.taxDetails.clear(id)
          break
      }
      return { left: await this.readModel.countItems() }
    })
  }

  private async getItem(id: string): Promise<CatchUpItem> {
    const [item] = await this.readModel.findItems(id)
    if (!item) throw new EntityNotFoundException('Catch-up item', id)
    return item
  }

  private assertCanPayBack(item: CatchUpItem) {
    if (item.kind !== 'transaction' || item.amount <= 0) {
      throw new BadRequestException(
        'Only a money-in transaction can pay an expense back'
      )
    }
  }

  private async applyCategory(
    item: CatchUpItem,
    categoryId: string,
    name: string | null
  ) {
    const category = UUID.test(categoryId)
      ? await this.categories.findOneBy({ id: categoryId })
      : null
    if (!category) throw new EntityNotFoundException('Category', categoryId)

    if (item.kind === 'group') {
      await this.groups.update({ id: item.id }, { categoryId, name })
      return
    }
    await this.categorizations.delete({ transaction: { id: item.id } })
    await this.categorizations.save({
      transaction: { id: item.id },
      category: { id: categoryId },
    })
    await this.transactions.update({ id: item.id }, { name })
  }

  private async applyPayback(item: CatchUpItem, input: ResolveInput) {
    this.assertCanPayBack(item)
    const expenseId = input.paybackOf!
    const [expense] = UUID.test(expenseId)
      ? await this.readModel.findPaybackCandidates({
          excludeId: item.id,
          transactionId: expenseId,
          limit: 1,
        })
      : []
    if (!expense) {
      throw new BadRequestException(
        `Transaction '${expenseId}' is not an expense this can pay back`
      )
    }

    if (expense.groupId) {
      await this.groupsService.update(expense.groupId, {
        addTransactionIds: [item.id],
      })
    } else {
      const categorization = await this.categorizations.findOne({
        where: { transaction: { id: expenseId } },
        relations: ['category'],
      })
      await this.groupsService.create({
        transactionIds: [expenseId, item.id],
        anchorTransactionId: expenseId,
        categoryId: categorization?.category.id ?? null,
      })
    }
    await this.transactions.update({ id: item.id }, { name: input.name })
  }
}
