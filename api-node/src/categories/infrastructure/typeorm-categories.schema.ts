import { EntitySchema } from 'typeorm'
import { Category, CATEGORY_KINDS } from '../domain/category.entity'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'

const CategoriesSchema = new EntitySchema<Category>({
  name: APP_MODULES.CATEGORIES,
  tableName: APP_MODULES.CATEGORIES,
  columns: {
    ...BaseSchema,
    name: {
      type: String,
    },
    parentId: {
      type: 'uuid',
      nullable: true,
    },
    kind: {
      type: 'enum',
      enum: CATEGORY_KINDS,
      nullable: true,
    },
    systemKey: {
      type: String,
      nullable: true,
      unique: true,
    },
  },
  relations: {
    parent: {
      type: 'many-to-one',
      target: APP_MODULES.CATEGORIES,
      joinColumn: { name: 'parentId' },
      // Deleting a category moves its children first (CategoriesService).
      onDelete: 'RESTRICT',
    },
  },
  checks: [
    {
      // Static roots: a key and a kind, no parent. User categories: a parent only.
      name: 'CHK_categories_root_shape',
      expression: `("systemKey" IS NULL AND "kind" IS NULL AND "parentId" IS NOT NULL) OR ("systemKey" IS NOT NULL AND "kind" IS NOT NULL AND "parentId" IS NULL)`,
    },
  ],
})

export default CategoriesSchema
