import { In } from 'typeorm'
import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { TaxEntry } from '../domain/tax-entry.entity'
import {
  TaxEntriesRepository,
  TaxEntryListItem,
} from '../domain/tax-entries.repository.interface'

export class TypeORMTaxEntriesRepository
  extends TypeORMBaseRepository<TaxEntry>
  implements TaxEntriesRepository
{
  protected module = APP_MODULES.TAX_ENTRIES

  async replaceForTransaction(
    transactionId: string,
    entries: Array<Pick<TaxEntry, 'type' | 'tax' | 'amount'>>
  ): Promise<void> {
    await this.repository().delete({ transactionId })
    if (!entries.length) return
    const [{ date }] = await this.manager().query<Array<{ date: string }>>(
      `SELECT to_char(date, 'YYYY-MM-DD') AS date FROM transactions WHERE id = $1`,
      [transactionId]
    )
    await this.repository().insert(
      entries.map((entry) => ({ ...entry, transactionId, date, note: null }))
    )
  }

  async findByTransactionIds(ids: string[]): Promise<TaxEntry[]> {
    if (!ids.length) return []
    return this.repository().findBy({ transactionId: In(ids) })
  }

  async totals() {
    const rows = await this.manager().query<
      Array<Pick<TaxEntry, 'tax' | 'type'> & { amount: string }>
    >(
      `SELECT tax, type, SUM(amount) AS amount
         FROM "taxEntries" GROUP BY tax, type`
    )
    return rows.map((row) => ({ ...row, amount: parseFloat(row.amount) }))
  }

  async findBetween(from: string, to: string) {
    const rows = await this.manager().query<
      Array<
        Omit<TaxEntry, 'amount'> & {
          amount: string
          transactionAmount: string | null
        }
      >
    >(
      `SELECT e.id, e."transactionId", e.type, e.tax, e.amount, e.note,
              to_char(e.date, 'YYYY-MM-DD') AS date,
              t.amount AS "transactionAmount"
         FROM "taxEntries" e
         LEFT JOIN transactions t ON t.id = e."transactionId"
        WHERE e.date BETWEEN $1::date AND $2::date`,
      [from, to]
    )
    return rows.map((row) => ({
      ...row,
      amount: parseFloat(row.amount),
      transactionAmount:
        row.transactionAmount === null
          ? null
          : parseFloat(row.transactionAmount),
    }))
  }

  async page(options: {
    limit: number
    before?: string
  }): Promise<TaxEntryListItem[] | null> {
    if (options.before) {
      const exists = await this.repository().countBy({ id: options.before })
      if (!exists) return null
    }
    const rows = await this.manager().query<
      Array<Omit<TaxEntryListItem, 'amount'> & { amount: string }>
    >(
      `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.type, e.tax,
              e.amount, e."transactionId",
              COALESCE(t.name, t.description, e.note, 'Adjustment') AS label
         FROM "taxEntries" e
         LEFT JOIN transactions t ON t.id = e."transactionId"
        WHERE $1::uuid IS NULL
           OR (e.date, e."createdAt", e.id) <
              (SELECT date, "createdAt", id FROM "taxEntries" WHERE id = $1)
        ORDER BY e.date DESC, e."createdAt" DESC, e.id DESC
        LIMIT $2`,
      [options.before ?? null, options.limit]
    )
    return rows.map((row) => ({ ...row, amount: parseFloat(row.amount) }))
  }
}
