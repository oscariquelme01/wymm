import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { CatchUpReadModel } from '../domain/catch-up-read-model.interface'

@Injectable()
export class TypeOrmCatchUpReadModel implements CatchUpReadModel {
  constructor(private readonly dataSource: DataSource) {}

  async countItems(): Promise<number> {
    // Same rows as the analytics read model; a group counts once (by its
    // id) as long as one of its members is still there.
    const [{ count }] = await this.dataSource.query<Array<{ count: number }>>(
      `SELECT COUNT(DISTINCT COALESCE(t."groupId", t.id))::int AS count
         FROM transactions t
         LEFT JOIN "transactionsCategorization" c ON c."transactionId" = t.id
         LEFT JOIN "transactionGroups" g ON g.id = t."groupId"
        WHERE t."deletedAt" IS NULL
          AND t."missingSince" IS NULL
          AND (
            (t."groupId" IS NULL AND c.id IS NULL)
            OR (t."groupId" IS NOT NULL AND g."categoryId" IS NULL)
          )`
    )
    return count
  }
}
