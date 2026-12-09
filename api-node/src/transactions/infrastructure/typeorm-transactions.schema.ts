import { EntitySchema } from 'typeorm'
import { Transaction } from '../domain/transaction.entity'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'

const TransactionsSchema = new EntitySchema<Transaction>({
  name: APP_MODULES.TRANSACTIONS,
  tableName: APP_MODULES.TRANSACTIONS,
  columns: {
    ...BaseSchema,
    amount: {
      type: 'decimal',
      transformer: {
        to: (value: number) => value,
        from: (value: string | null) => (value === null ? 0 : parseFloat(value)),
      },
    },
    currency: {
      type: String,
    },
    date: {
      type: Date,
    },
    description: {
      type: String,
    },
    entryReference: {
      type: String,
      nullable: true,
    },
    bankStatus: {
      type: String,
      nullable: true,
    },
    fingerprint: {
      type: String,
      nullable: true,
    },
    valueDate: {
      type: 'date',
      nullable: true,
    },
    bookingDate: {
      type: 'date',
      nullable: true,
    },
    transactionDate: {
      type: 'date',
      nullable: true,
    },
    missingSince: {
      type: 'timestamp',
      nullable: true,
    },
    creditorName: {
      type: String,
      nullable: true,
    },
    debtorName: {
      type: String,
      nullable: true,
    },
    groupId: {
      type: 'uuid',
      nullable: true,
    },
    transferGroupId: {
      type: String,
      nullable: true,
    },
  },
  indices: [
    { name: 'IDX_transactions_groupId', columns: ['groupId'] },
    {
      name: 'UQ_transactions_account_entryReference',
      columns: ['account', 'entryReference'],
      unique: true,
      where: '"entryReference" IS NOT NULL',
    },
  ],
  relations: {
    account: {
      type: 'many-to-one',
      target: APP_MODULES.ACCOUNTS,
      joinColumn: {
        name: 'accountId',
      },
      onDelete: 'CASCADE',
    },
    group: {
      type: 'many-to-one',
      target: APP_MODULES.TRANSACTION_GROUPS,
      joinColumn: { name: 'groupId' },
      // Deleting a group (dissolving it) releases its members.
      onDelete: 'SET NULL',
    },
    transactionCategorization: {
      type: 'one-to-one',
      target: APP_MODULES.TRANSACTIONS_CATEGORIZATION,
      inverseSide: 'transaction',
    },
  },
})

export default TransactionsSchema
