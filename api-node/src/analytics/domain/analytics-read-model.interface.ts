import { AnalyticsRow } from './units'

export const ANALYTICS_READ_MODEL = 'ANALYTICS_READ_MODEL'

export interface AnalyticsReadModel {
  /**
   * Every row a summary of [from, to] may need: ungrouped rows dated in the
   * range, plus every grouped row regardless of date (a group counts on its
   * main transaction's date, which only the full group can tell).
   */
  findRows(range: { from?: string; to?: string }): Promise<AnalyticsRow[]>
}
