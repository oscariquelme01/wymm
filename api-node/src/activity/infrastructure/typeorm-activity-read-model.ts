import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { ActivityReadModel } from '../domain/activity-read-model.interface'
import { ActivityRow } from '../domain/activity-item'
import { AccountRole } from 'src/accounts/domain/account.entity'
import { detailsFrom } from 'src/transactions/domain/tax'
import { TaxEntryType } from 'src/transactions/domain/tax-entry.entity'

type RawRow = {
  id: string
  amount: string
  date: string
  description: string
  name: string | null
  accountId: string
  institution: string
  role: AccountRole | null
  categoryId: string | null
  groupId: string | null
  groupName: string | null
  groupCategoryId: string | null
  anchorTransactionId: string | null
}

/** Present rows only: the same rows analytics and catch-up see. */
const SELECT_PRESENT_ROWS = `
  SELECT t.id, t.amount, to_char(t.date, 'YYYY-MM-DD') AS date,
         t.description, t.name,
         a.id AS "accountId", a.institution, a.role,
         c."categoryId",
         g.id AS "groupId", g.name AS "groupName",
         g."categoryId" AS "groupCategoryId", g."anchorTransactionId"
    FROM transactions t
    JOIN accounts a ON a.id = t."accountId"
    LEFT JOIN "transactionsCategorization" c ON c."transactionId" = t.id
    LEFT JOIN "transactionGroups" g ON g.id = t."groupId"
   WHERE t."deletedAt" IS NULL
     AND t."missingSince" IS NULL`

@Injectable()
export class TypeOrmActivityReadModel implements ActivityReadModel {
  constructor(private readonly dataSource: DataSource) {}

  async findRows(range: {
    from?: string
    to?: string
  }): Promise<ActivityRow[]> {
    const rows = await this.dataSource.query<RawRow[]>(
      `${SELECT_PRESENT_ROWS}
         AND (
           t."groupId" IS NOT NULL
           OR (($1::date IS NULL OR t.date >= $1::date)
               AND ($2::date IS NULL OR t.date < $2::date + 1))
         )`,
      [range.from ?? null, range.to ?? null]
    )
    return this.withTax(rows)
  }

  async findRowsOf(id: string): Promise<ActivityRow[]> {
    const rows = await this.dataSource.query<RawRow[]>(
      `${SELECT_PRESENT_ROWS}
         AND (
           t.id = $1
           OR t."groupId" = $1
           OR t."groupId" = (SELECT "groupId" FROM transactions WHERE id = $1)
         )`,
      [id]
    )
    return this.withTax(rows)
  }

  /** Attaches each transaction's tax details, built back from its entries. */
  private async withTax(rows: RawRow[]): Promise<ActivityRow[]> {
    const entries = await this.dataSource.query<
      Array<{ transactionId: string; type: TaxEntryType; amount: string }>
    >(
      `SELECT "transactionId", type, amount FROM "taxEntries"
        WHERE "transactionId" = ANY($1::uuid[])`,
      [rows.map((row) => row.id)]
    )
    return rows.map((row) => ({
      ...toRow(row),
      tax: detailsFrom(
        entries
          .filter((entry) => entry.transactionId === row.id)
          .map((entry) => ({ ...entry, amount: parseFloat(entry.amount) }))
      ),
    }))
  }
}

function toRow(row: RawRow): Omit<ActivityRow, 'tax'> {
  return {
    id: row.id,
    date: row.date,
    amount: parseFloat(row.amount),
    description: row.description,
    name: row.name,
    account: {
      id: row.accountId,
      institution: row.institution,
      role: row.role,
    },
    categoryId: row.categoryId,
    group: row.groupId
      ? {
          id: row.groupId,
          name: row.groupName,
          categoryId: row.groupCategoryId,
          anchorTransactionId: row.anchorTransactionId,
        }
      : null,
  }
}
