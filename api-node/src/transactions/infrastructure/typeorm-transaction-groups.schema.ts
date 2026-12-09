import { EntitySchema } from 'typeorm'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'
import {
  TRANSACTION_GROUP_SOURCES,
  TransactionGroup,
} from '../domain/transaction-group.entity'

const TransactionGroupsSchema = new EntitySchema<
  TransactionGroup & { anchorTransaction?: unknown }
>({
  name: APP_MODULES.TRANSACTION_GROUPS,
  tableName: APP_MODULES.TRANSACTION_GROUPS,
  columns: {
    ...BaseSchema,
    name: {
      type: String,
      nullable: true,
    },
    categoryId: {
      type: 'uuid',
      nullable: true,
    },
    anchorTransactionId: {
      type: 'uuid',
      nullable: true,
    },
    source: {
      type: 'enum',
      enum: TRANSACTION_GROUP_SOURCES,
      default: 'user',
    },
  },
  relations: {
    category: {
      type: 'many-to-one',
      target: APP_MODULES.CATEGORIES,
      joinColumn: { name: 'categoryId' },
      // Deleting a category moves its groups first (CategoriesService).
      onDelete: 'RESTRICT',
    },
    anchorTransaction: {
      type: 'many-to-one',
      target: APP_MODULES.TRANSACTIONS,
      joinColumn: { name: 'anchorTransactionId' },
      // A deleted anchor falls back to the default main transaction.
      onDelete: 'SET NULL',
    },
  },
})

export default TransactionGroupsSchema
