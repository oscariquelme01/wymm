import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { Category } from '../domain/category.entity'
import { CategoriesRepository } from '../domain/categories.repository.interface'

export class TypeORMCategoriesRepository
  extends TypeORMBaseRepository<Category>
  implements CategoriesRepository
{
  protected module = APP_MODULES.CATEGORIES

  async deleteMovingContentsTo(id: string, parentId: string): Promise<void> {
    await this.manager().transaction(async (manager) => {
      await manager.query(
        `UPDATE "categories" SET "parentId" = $2 WHERE "parentId" = $1`,
        [id, parentId]
      )
      await manager.query(
        `UPDATE "transactionsCategorization" SET "categoryId" = $2 WHERE "categoryId" = $1`,
        [id, parentId]
      )
      await manager.query(
        `UPDATE "transactionGroups" SET "categoryId" = $2 WHERE "categoryId" = $1`,
        [id, parentId]
      )
      await manager.query(`DELETE FROM "categories" WHERE "id" = $1`, [id])
    })
  }
}
