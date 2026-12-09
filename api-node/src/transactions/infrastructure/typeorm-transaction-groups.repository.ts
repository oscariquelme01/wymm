import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { TransactionGroup } from '../domain/transaction-group.entity'
import { TransactionGroupsRepository } from '../domain/transaction-groups.repository.interface'

export class TypeORMTransactionGroupsRepository
  extends TypeORMBaseRepository<TransactionGroup>
  implements TransactionGroupsRepository
{
  protected module = APP_MODULES.TRANSACTION_GROUPS

  async dissolveUndersized(): Promise<string[]> {
    const rows = await this.manager().query<Array<{ id: string }>>(
      `SELECT g."id" FROM "transactionGroups" g
       LEFT JOIN "transactions" t ON t."groupId" = g."id"
       GROUP BY g."id" HAVING COUNT(t."id") < 2`
    )
    const ids = rows.map((row) => row.id)
    if (!ids.length) return []
    await this.manager().query(
      `UPDATE "transactions" SET "groupId" = NULL WHERE "groupId" = ANY($1)`,
      [ids]
    )
    await this.manager().query(
      `DELETE FROM "transactionGroups" WHERE "id" = ANY($1)`,
      [ids]
    )
    return ids
  }
}
