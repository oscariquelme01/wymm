import { CatchUpItem, PaybackCandidate } from './catch-up-item'
import { SuggestionInput } from './suggestions'

export const CATCH_UP_READ_MODEL = 'CATCH_UP_READ_MODEL'

/**
 * The catch-up queue: things waiting for the user's review. An item is one
 * analytics unit (an ungrouped transaction, or a whole group) with no
 * category. Rows the bank stopped returning (missing) and deleted rows are
 * not items. All accounts, all time.
 */
export interface CatchUpReadModel {
  countItems(): Promise<number>

  /** The whole queue, oldest first; or just the item with this id. */
  findItems(id?: string): Promise<CatchUpItem[]>

  /**
   * Expenses money in could pay back, newest first: outflows still reported
   * by the bank, not in a transfer group, other than `excludeId`.
   * `q` matches name or description, ignoring case and accents.
   */
  findPaybackCandidates(options: {
    excludeId: string
    q?: string
    limit: number
    /** Only this expense (to check one). */
    transactionId?: string
  }): Promise<PaybackCandidate[]>

  /** Ungrouped queue transactions without a suggestion (optionally among `ids`). */
  findUnsuggested(ids?: string[]): Promise<SuggestionInput[]>
}
