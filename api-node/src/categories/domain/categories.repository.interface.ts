import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { Category } from './category.entity'

export const CATEGORIES_REPOSITORY = 'CATEGORIES_REPOSITORY'
export interface CategoriesRepository extends BaseRepository<Category> {
  /**
   * Atomically moves everything that points at `id` (child categories,
   * categorizations and transaction groups) to `parentId`, then deletes `id`.
   */
  deleteMovingContentsTo(id: string, parentId: string): Promise<void>
}
