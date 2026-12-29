import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import {
  TRANSACTIONS_REPOSITORY,
  type TransactionsRepository,
} from '../domain/transactions.repository.interface'
import {
  TAX_ENTRIES_REPOSITORY,
  type TaxEntriesRepository,
} from '../domain/tax-entries.repository.interface'
import {
  UNIT_OF_WORK,
  type UnitOfWork,
} from 'src/db/domain/unit-of-work.interface'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'
import {
  checkTaxDetails,
  detailsFrom,
  entriesFor,
  mergeTaxDetails,
  reservesOf,
  TaxDetails,
  TaxDetailsInput,
} from '../domain/tax'
import { Tax } from '../domain/tax-entry.entity'

/**
 * A transaction's tax details, stored as tax entries. The only writer of a
 * transaction's entries: they're always replaced as a set.
 */
@Injectable()
export class TaxDetailsService {
  constructor(
    @Inject(TRANSACTIONS_REPOSITORY)
    private readonly transactions: TransactionsRepository,
    @Inject(TAX_ENTRIES_REPOSITORY)
    private readonly entries: TaxEntriesRepository,
    @Inject(UNIT_OF_WORK)
    private readonly unitOfWork: UnitOfWork
  ) {}

  /** Replaces the parts `input` carries (null clears one). 400 when they don't fit the transaction. */
  async apply(transactionId: string, input: TaxDetailsInput): Promise<void> {
    if (!Object.keys(input).length) return
    await this.unitOfWork.run(async () => {
      const transaction = await this.transactions.findOne({
        where: { id: transactionId },
        relations: ['account'],
      })
      if (!transaction) {
        throw new EntityNotFoundException('Transaction', transactionId)
      }
      const details = mergeTaxDetails(
        transaction.amount,
        await this.detailsOf(transactionId),
        input
      )
      const error = checkTaxDetails(details, {
        amount: transaction.amount,
        onTreasury: transaction.account.role === 'treasury',
      })
      if (error) throw new BadRequestException(error)
      await this.entries.replaceForTransaction(
        transactionId,
        entriesFor(transaction.amount, details)
      )
    })
  }

  async clear(transactionId: string): Promise<void> {
    await this.entries.delete({ transactionId })
  }

  async detailsOf(transactionId: string): Promise<TaxDetails | null> {
    return detailsFrom(await this.entries.findBy({ transactionId }))
  }

  async reserves(): Promise<Record<Tax, number>> {
    return reservesOf(await this.entries.totals())
  }
}
