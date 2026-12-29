import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { TaxEntry } from './tax-entry.entity'

export const TAX_ENTRIES_REPOSITORY = 'TAX_ENTRIES_REPOSITORY'

export type TaxEntryListItem = Pick<
  TaxEntry,
  'type' | 'tax' | 'amount' | 'date' | 'transactionId'
> & {
  id: string
  /** The transaction's name (or bank text), or the adjustment's note. */
  label: string
}

export interface TaxEntriesRepository extends BaseRepository<TaxEntry> {
  /** Deletes the transaction's entries and writes these instead, on its date. */
  replaceForTransaction(
    transactionId: string,
    entries: Array<Pick<TaxEntry, 'type' | 'tax' | 'amount'>>
  ): Promise<void>

  findByTransactionIds(ids: string[]): Promise<TaxEntry[]>

  /** Totals per tax and type, over every entry (for the reserves). */
  totals(): Promise<Array<Pick<TaxEntry, 'tax' | 'type' | 'amount'>>>

  /** Entries dated in [from, to], with their transaction's amount (null for adjustments). */
  findBetween(
    from: string,
    to: string
  ): Promise<Array<TaxEntry & { transactionAmount: number | null }>>

  /**
   * Newest first (date, then creation, then id), after the entry `before`.
   * Null when `before` isn't an entry.
   */
  page(options: {
    limit: number
    before?: string
  }): Promise<TaxEntryListItem[] | null>
}
