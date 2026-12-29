import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { CatchUpReadModel } from '../domain/catch-up-read-model.interface'
import {
  buildCatchUpItems,
  CatchUpItem,
  PaybackCandidate,
} from '../domain/catch-up-item'
import { maskSensitive, SuggestionInput } from '../domain/suggestions'
import { txContext } from 'src/db/infrastructure/typeorm-transaction-context'
import { AccountRole } from 'src/accounts/domain/account.entity'
import { SuggestionConfidence } from '../domain/transaction-suggestion.entity'

/**
 * Rows (`t`) that make up the queue: same rows as the analytics read model,
 * and one of them is enough for its group to be an item. Every query below
 * uses these two, so the count and the list can't disagree.
 */
const QUEUE_JOINS = `
  LEFT JOIN "transactionsCategorization" c ON c."transactionId" = t.id
  LEFT JOIN "transactionGroups" g ON g.id = t."groupId"`
const IN_QUEUE = `
  t."deletedAt" IS NULL
  AND t."missingSince" IS NULL
  AND (
    (t."groupId" IS NULL AND c.id IS NULL)
    OR (t."groupId" IS NOT NULL AND g."categoryId" IS NULL)
  )`

/** Lowercase without accents, in SQL; `normalizeSearch` does the same in TS. */
const FROM_ACCENTED = 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ'
const TO_PLAIN = 'aaaaaeeeeiiiiooooouuuuncaaaaaeeeeiiiiooooouuuunc'
const unaccent = (sql: string) =>
  `lower(translate(${sql}, '${FROM_ACCENTED}', '${TO_PLAIN}'))`

export function normalizeSearch(q: string): string {
  return q
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\\%_]/g, (char) => `\\${char}`)
}

type QueueRaw = {
  id: string
  amount: string
  date: string
  description: string
  name: string | null
  accountId: string
  institution: string
  role: AccountRole | null
  groupId: string | null
  groupName: string | null
  anchorTransactionId: string | null
  suggestionId: string | null
  suggestedName: string | null
  suggestedCategoryId: string | null
  confidence: SuggestionConfidence | null
  reasoning: string | null
}

@Injectable()
export class TypeOrmCatchUpReadModel implements CatchUpReadModel {
  constructor(private readonly dataSource: DataSource) {}

  /** Joins the caller's unit of work, if any, to see its own writes. */
  private query<T>(sql: string, parameters: unknown[] = []): Promise<T> {
    const manager = txContext.getStore()?.manager ?? this.dataSource.manager
    return manager.query<T>(sql, parameters)
  }

  async countItems(): Promise<number> {
    const [{ count }] = await this.query<Array<{ count: number }>>(
      `SELECT COUNT(DISTINCT COALESCE(t."groupId", t.id))::int AS count
         FROM transactions t ${QUEUE_JOINS}
        WHERE ${IN_QUEUE}`
    )
    return count
  }

  async findItems(id?: string): Promise<CatchUpItem[]> {
    const rows = await this.query<QueueRaw[]>(
      `SELECT t.id, t.amount, to_char(t.date, 'YYYY-MM-DD') AS date,
              t.description, t.name,
              a.id AS "accountId", a.institution, a.role,
              g.id AS "groupId", g.name AS "groupName", g."anchorTransactionId",
              s.id AS "suggestionId", s.name AS "suggestedName",
              s."categoryId" AS "suggestedCategoryId", s.confidence, s.reasoning
         FROM transactions t ${QUEUE_JOINS}
         JOIN accounts a ON a.id = t."accountId"
         LEFT JOIN "transactionSuggestions" s ON s."transactionId" = t.id
        WHERE ${IN_QUEUE}
          AND ($1::uuid IS NULL OR t.id = $1 OR t."groupId" = $1)`,
      [id ?? null]
    )
    const items = buildCatchUpItems(
      rows.map((row) => ({
        id: row.id,
        amount: parseFloat(row.amount),
        date: row.date,
        description: row.description,
        name: row.name,
        account: {
          id: row.accountId,
          institution: row.institution,
          role: row.role,
        },
        group: row.groupId
          ? {
              id: row.groupId,
              name: row.groupName,
              anchorTransactionId: row.anchorTransactionId,
            }
          : null,
        proposal: row.suggestionId
          ? {
              name: row.suggestedName,
              categoryId: row.suggestedCategoryId,
              confidence: row.confidence!,
              reasoning: row.reasoning!,
            }
          : null,
      }))
    )
    // A member's id also matches its group's rows: keep the exact item only.
    return id ? items.filter((item) => item.id === id) : items
  }

  async findPaybackCandidates(options: {
    excludeId: string
    q?: string
    limit: number
    transactionId?: string
  }): Promise<PaybackCandidate[]> {
    const rows = await this.query<
      Array<Omit<PaybackCandidate, 'amount'> & { amount: string }>
    >(
      `SELECT t.id AS "transactionId", t."groupId",
              COALESCE(t.name, t.description) AS name,
              to_char(t.date, 'YYYY-MM-DD') AS date,
              COALESCE(m.total, t.amount) AS amount,
              COALESCE(m.paybacks, 0) AS paybacks
         FROM transactions t
         LEFT JOIN "transactionGroups" g ON g.id = t."groupId"
         LEFT JOIN LATERAL (
           SELECT SUM(member.amount) AS total,
                  COUNT(*) FILTER (WHERE member.amount > 0)::int AS paybacks
             FROM transactions member
            WHERE member."groupId" = t."groupId"
              AND member."deletedAt" IS NULL
              AND member."missingSince" IS NULL
         ) m ON t."groupId" IS NOT NULL
        WHERE t.amount < 0
          AND t."deletedAt" IS NULL
          AND t."missingSince" IS NULL
          AND (g.source IS NULL OR g.source <> 'transfer')
          AND t.id <> $1
          AND ($2::text IS NULL
               OR ${unaccent(`COALESCE(t.name, '') || ' ' || t.description`)}
                  LIKE '%' || $2 || '%')
          AND ($3::uuid IS NULL OR t.id = $3)
        ORDER BY t.date DESC, t.id DESC
        LIMIT $4`,
      [
        options.excludeId,
        options.q ? normalizeSearch(options.q) : null,
        options.transactionId ?? null,
        options.limit,
      ]
    )
    return rows.map((row) => ({ ...row, amount: parseFloat(row.amount) }))
  }

  async findUnsuggested(ids?: string[]): Promise<SuggestionInput[]> {
    const rows = await this.query<
      Array<{
        id: string
        amount: string
        date: string
        description: string
        counterpartyName: string | null
      }>
    >(
      `SELECT t.id, t.amount, to_char(t.date, 'YYYY-MM-DD') AS date,
              t.description,
              CASE WHEN t.amount < 0 THEN t."creditorName" ELSE t."debtorName" END
                AS "counterpartyName"
         FROM transactions t ${QUEUE_JOINS}
        WHERE ${IN_QUEUE}
          AND t."groupId" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "transactionSuggestions" s WHERE s."transactionId" = t.id
          )
          AND ($1::uuid[] IS NULL OR t.id = ANY($1))
        ORDER BY t.date, t.id`,
      [ids ?? null]
    )
    return rows.map((row) => ({
      id: row.id,
      amount: parseFloat(row.amount),
      date: row.date,
      description: maskSensitive(row.description),
      counterpartyName: row.counterpartyName,
    }))
  }
}
