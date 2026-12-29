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
  taxTransactionId: string | null
  vatCollected: string | null
  irpfWithheld: string | null
  irpfSetAside: string | null
  vatDeductible: string | null
  irpfDeduction: string | null
  taxPaid: boolean | null
}

/** Each transaction's tax entries, totalled per kind (positive amounts). */
const TAX_TOTALS = `
  SELECT "transactionId",
         SUM(amount) FILTER (WHERE type = 'vat_collected') AS "vatCollected",
         SUM(amount) FILTER (WHERE type = 'irpf_withheld') AS "irpfWithheld",
         SUM(amount) FILTER (WHERE type = 'irpf_set_aside') AS "irpfSetAside",
         -SUM(amount) FILTER (WHERE type = 'vat_deductible') AS "vatDeductible",
         -SUM(amount) FILTER (WHERE type = 'irpf_deduction') AS "irpfDeduction",
         bool_or(type IN ('vat_paid', 'irpf_paid')) AS "taxPaid"
    FROM "taxEntries"
   WHERE "transactionId" IS NOT NULL
   GROUP BY "transactionId"`

const money = (value: string | null) => (value === null ? 0 : parseFloat(value))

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
              g."anchorTransactionId",
              x."transactionId" AS "taxTransactionId",
              x."vatCollected", x."irpfWithheld", x."irpfSetAside",
              x."vatDeductible", x."irpfDeduction", x."taxPaid"
         FROM transactions t
         LEFT JOIN "transactionsCategorization" c ON c."transactionId" = t.id
         LEFT JOIN "transactionGroups" g ON g.id = t."groupId"
         LEFT JOIN (${TAX_TOTALS}) x ON x."transactionId" = t.id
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
      tax: row.taxTransactionId
        ? {
            vatCollected: money(row.vatCollected),
            irpfWithheld: money(row.irpfWithheld),
            irpfSetAside: money(row.irpfSetAside),
            vatDeductible: money(row.vatDeductible),
            irpfDeduction: money(row.irpfDeduction),
            taxPaid: !!row.taxPaid,
          }
        : null,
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
