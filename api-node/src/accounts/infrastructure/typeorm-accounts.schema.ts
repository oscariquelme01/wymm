import { EntitySchema } from 'typeorm'
import { Account, ACCOUNT_ROLES } from '../domain/account.entity'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'

const AccountsSchema = new EntitySchema<Account>({
  name: APP_MODULES.ACCOUNTS,
  tableName: APP_MODULES.ACCOUNTS,
  columns: {
    ...BaseSchema,
    name: {
      type: String,
    },
    currency: {
      type: String,
    },
    role: {
      type: 'enum',
      enum: ACCOUNT_ROLES,
      nullable: true,
    },
    institution: {
      type: String,
    },
    balance: {
      type: 'decimal',
      transformer: {
        to: (value: number) => value,
        from: (value: string | null) =>
          value === null ? 0 : parseFloat(value),
      },
    },
    externalId: {
      type: String,
    },
    iban: {
      type: String,
      nullable: true,
    },
    identificationHash: {
      type: String,
      nullable: true,
    },
  },
  indices: [
    // At most one treasury account (also checked by UpdateAccountUseCase).
    {
      name: 'UQ_accounts_treasury',
      columns: ['role'],
      unique: true,
      where: `"role" = 'treasury'`,
    },
  ],
  relations: {
    session: {
      type: 'many-to-one',
      target: APP_MODULES.SESSIONS,
    },
  },
})

export default AccountsSchema
