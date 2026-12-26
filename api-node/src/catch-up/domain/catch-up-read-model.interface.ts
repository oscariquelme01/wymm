export const CATCH_UP_READ_MODEL = 'CATCH_UP_READ_MODEL'

/**
 * The catch-up queue: things waiting for the user's review. An item is one
 * analytics unit (an ungrouped transaction, or a whole group) with no
 * category. Rows the bank stopped returning (missing) and deleted rows are
 * not items. All accounts, all time.
 */
export interface CatchUpReadModel {
  countItems(): Promise<number>
}
