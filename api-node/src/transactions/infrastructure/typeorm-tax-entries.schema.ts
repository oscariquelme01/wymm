import { EntitySchema } from 'typeorm'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'
import { TAX_ENTRY_TYPES, TAXES, TaxEntry } from '../domain/tax-entry.entity'

const TaxEntriesSchema = new EntitySchema<TaxEntry & { transaction?: unknown }>(
  {
    name: APP_MODULES.TAX_ENTRIES,
    tableName: APP_MODULES.TAX_ENTRIES,
    columns: {
      ...BaseSchema,
      transactionId: {
        type: 'uuid',
        nullable: true,
      },
      type: {
        type: 'enum',
        enum: TAX_ENTRY_TYPES,
      },
      tax: {
        type: 'enum',
        enum: TAXES,
      },
      amount: {
        type: 'decimal',
        transformer: {
          to: (value: number) => value,
          from: (value: string | null) =>
            value === null ? 0 : parseFloat(value),
        },
      },
      date: {
        type: 'date',
      },
      note: {
        type: String,
        nullable: true,
      },
    },
    indices: [
      { name: 'IDX_taxEntries_transactionId', columns: ['transactionId'] },
    ],
    relations: {
      transaction: {
        type: 'many-to-one',
        target: APP_MODULES.TRANSACTIONS,
        joinColumn: { name: 'transactionId' },
        onDelete: 'CASCADE',
      },
    },
  }
)

export default TaxEntriesSchema
