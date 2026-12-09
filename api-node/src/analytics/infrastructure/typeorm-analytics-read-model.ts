import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { AnalyticsReadModel } from '../domain/analytics-read-model.interface'
import { AnalyticsRow } from '../domain/units'

type RawRow = {
  id: string
  amount: string
  currency: string
  date: string
  categoryId: string | null
  missing: boolean
  groupId: string | null
  groupCategoryId: string | null
  anchorTransactionId: string | null
}

@Injectable()
export class TypeOrmAnalyticsReadModel implements AnalyticsReadModel {
  constructor(private readonly dataSource: DataSource) {}

  async findRows(range: {
    from?: string
    to?: string
  }): Promise<AnalyticsRow[]> {
    const rows = await this.dataSource.query<RawRow[]>(
      `SELECT t.id, t.amount, t.currency,
              to_char(t.date, 'YYYY-MM-DD') AS date,
              c."categoryId",
              t."missingSince" IS NOT NULL AS missing,
              g.id AS "groupId",
              g."categoryId" AS "groupCategoryId",
              g."anchorTransactionId"
         FROM transactions t
         LEFT JOIN "transactionsCategorization" c ON c."transactionId" = t.id
         LEFT JOIN "transactionGroups" g ON g.id = t."groupId"
        WHERE t."deletedAt" IS NULL
          AND (
            t."groupId" IS NOT NULL
            OR (($1::date IS NULL OR t.date >= $1::date)
                AND ($2::date IS NULL OR t.date < $2::date + 1))
          )`,
      [range.from ?? null, range.to ?? null]
    )
    return rows.map((row) => ({
      id: row.id,
      amount: parseFloat(row.amount),
      currency: row.currency,
      date: row.date,
      categoryId: row.categoryId,
      missing: row.missing,
      group: row.groupId
        ? {
            id: row.groupId,
            categoryId: row.groupCategoryId,
            anchorTransactionId: row.anchorTransactionId,
          }
        : null,
    }))
  }
}
