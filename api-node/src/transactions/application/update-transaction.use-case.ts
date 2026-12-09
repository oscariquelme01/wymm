import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from '../domain/transactions.repository.interface'
import {
  TRANSACTIONS_CATEGORIZATION_REPOSITORY,
  type TransactionsCategorizationRepository,
} from '../domain/transactions-categorization.repository'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'
import { Transaction } from '../domain/transaction.entity'

/** What a user may change. Amount, dates, account etc. always come from the bank. */
export type UpdateTransactionInput = {
  /** A display name; the bank's original stays in the fingerprint. */
  description?: unknown
  /** A category id, or null to make the transaction uncategorized again. */
  categoryId?: unknown
}

const EDITABLE_FIELDS = ['description', 'categoryId']

@Injectable()
export class UpdateTransactionUseCase {
  private readonly logger = new Logger(UpdateTransactionUseCase.name)

  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository,
    @Inject(TRANSACTIONS_CATEGORIZATION_REPOSITORY)
    private readonly categorizationRepository: TransactionsCategorizationRepository,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categoriesRepository: CategoriesRepository
  ) {}

  async execute(
    id: string,
    input: UpdateTransactionInput
  ): Promise<Transaction> {
    const readOnly = Object.keys(input).filter(
      (key) => !EDITABLE_FIELDS.includes(key)
    )
    if (readOnly.length) {
      throw new BadRequestException(
        `Only ${EDITABLE_FIELDS.join(' and ')} can be changed. Read-only (from the bank): ${readOnly.join(', ')}`
      )
    }

    const transaction = await this.transactionsRepository.findOneBy({ id })
    if (!transaction) throw new EntityNotFoundException('Transaction', id)

    if (input.description !== undefined) {
      if (typeof input.description !== 'string' || !input.description.trim()) {
        throw new BadRequestException('description must be a non-empty string')
      }
      await this.transactionsRepository.update(
        { id },
        { description: input.description.trim() }
      )
    }

    if (input.categoryId === null) {
      await this.categorizationRepository.delete({ transaction: { id } })
    } else if (input.categoryId !== undefined) {
      if (typeof input.categoryId !== 'string') {
        throw new BadRequestException(
          'categoryId must be a category id or null'
        )
      }
      await this.categorize(id, input.categoryId)
    }

    this.logger.debug(`Updated transaction ${id}: ${JSON.stringify(input)}`)
    return (await this.transactionsRepository.findOne({
      where: { id },
      relations: [
        'account',
        'transactionCategorization',
        'transactionCategorization.category',
      ],
    }))!
  }

  private async categorize(transactionId: string, categoryId: string) {
    const category = await this.categoriesRepository.findOneBy({
      id: categoryId,
    })
    if (!category) throw new EntityNotFoundException('Category', categoryId)

    const existing = await this.categorizationRepository.findOneBy({
      transaction: { id: transactionId },
    })
    if (existing) {
      await this.categorizationRepository.update(
        { id: existing.id },
        { category: { id: categoryId } }
      )
    } else {
      await this.categorizationRepository.save({
        transaction: { id: transactionId },
        category: { id: categoryId },
      })
    }
  }
}
