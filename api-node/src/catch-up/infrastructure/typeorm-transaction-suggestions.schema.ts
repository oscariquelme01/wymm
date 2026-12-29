import { EntitySchema } from 'typeorm'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'
import {
  SUGGESTION_CONFIDENCES,
  TransactionSuggestion,
} from '../domain/transaction-suggestion.entity'

const TransactionSuggestionsSchema = new EntitySchema<
  TransactionSuggestion & { transaction?: unknown; category?: unknown }
>({
  name: APP_MODULES.TRANSACTION_SUGGESTIONS,
  tableName: APP_MODULES.TRANSACTION_SUGGESTIONS,
  columns: {
    ...BaseSchema,
    transactionId: {
      type: 'uuid',
      unique: true,
    },
    name: {
      type: String,
      nullable: true,
    },
    categoryId: {
      type: 'uuid',
      nullable: true,
    },
    confidence: {
      type: 'enum',
      enum: SUGGESTION_CONFIDENCES,
    },
    reasoning: {
      type: String,
    },
  },
  relations: {
    transaction: {
      type: 'many-to-one',
      target: APP_MODULES.TRANSACTIONS,
      joinColumn: { name: 'transactionId' },
      onDelete: 'CASCADE',
    },
    category: {
      type: 'many-to-one',
      target: APP_MODULES.CATEGORIES,
      joinColumn: { name: 'categoryId' },
      onDelete: 'SET NULL',
    },
  },
})

export default TransactionSuggestionsSchema
