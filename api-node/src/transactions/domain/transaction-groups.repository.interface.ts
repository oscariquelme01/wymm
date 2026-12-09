import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { TransactionGroup } from './transaction-group.entity'

export const TRANSACTION_GROUPS_REPOSITORY = 'TRANSACTION_GROUPS_REPOSITORY'

export interface TransactionGroupsRepository extends BaseRepository<TransactionGroup> {
  /**
   * Dissolves every group left with fewer than 2 member rows (e.g. after
   * sync deleted a member): members leave the group, the group is deleted.
   * Returns the ids of the dissolved groups.
   */
  dissolveUndersized(): Promise<string[]>
}
