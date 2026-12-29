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
import { TaxDetailsService } from './tax-details.service'
import { parseTaxDetailsInput, TaxDetailsInput } from '../domain/tax'
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from 'src/db/domain/unit-of-work.interface'

/** What a user may change. Amount, dates, account etc. always come from the bank. */
export type UpdateTransactionInput = {
  /** A display name (string), or null to show the bank's description again. */
  name?: unknown
  /** A category id, or null to make the transaction uncategorized again. */
  categoryId?: unknown
  /** Tax details: each present part replaces that part, null clears it. */
  invoice?: unknown
  taxPayment?: unknown
  business?: unknown
}

const EDITABLE_FIELDS = [
  'name',
  'categoryId',
  'invoice',
  'taxPayment',
  'business',
]

@Injectable()
export class UpdateTransactionUseCase {
  private readonly logger = new Logger(UpdateTransactionUseCase.name)

  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactionsRepository: TransactionsRepository,
    @Inject(TRANSACTIONS_CATEGORIZATION_REPOSITORY)
    private readonly categorizationRepository: TransactionsCategorizationRepository,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categoriesRepository: CategoriesRepository,
    private readonly taxDetails: TaxDetailsService,
    @Inject(UNIT_OF_WORK)
    private readonly unitOfWork: UnitOfWork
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
        `Only ${EDITABLE_FIELDS.join(', ')} can be changed. Read-only (from the bank): ${readOnly.join(', ')}`
      )
    }
    const tax = parseTaxDetailsInput(input as Record<string, unknown>)
    if ('error' in tax) throw new BadRequestException(tax.error)

    // All or nothing: a tax part that doesn't fit undoes the rename too.
    await this.unitOfWork.run(() => this.update(id, input, tax.details))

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

  private async update(
    id: string,
    input: UpdateTransactionInput,
    tax: TaxDetailsInput
  ) {
    const transaction = await this.transactionsRepository.findOneBy({ id })
    if (!transaction) throw new EntityNotFoundException('Transaction', id)

    if (input.name !== undefined) {
      if (input.name !== null && typeof input.name !== 'string') {
        throw new BadRequestException('name must be a string or null')
      }
      await this.transactionsRepository.update(
        { id },
        { name: input.name?.trim() || null }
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

    await this.taxDetails.apply(id, tax)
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
