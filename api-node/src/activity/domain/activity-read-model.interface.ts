import { ActivityRow } from './activity-item'

export const ACTIVITY_READ_MODEL = 'ACTIVITY_READ_MODEL'

/** Present transactions (not missing, not deleted), all accounts. */
export interface ActivityReadModel {
  /**
   * Ungrouped rows dated in [from, to] (inclusive, when given) and every
   * grouped row, since a group's date is only known once it's assembled.
   */
  findRows(range: { from?: string; to?: string }): Promise<ActivityRow[]>

  /** The rows of the item `id` belongs to: a transaction, its group, or a group. */
  findRowsOf(id: string): Promise<ActivityRow[]>
}
