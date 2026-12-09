import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Schema for reconcile-based sync.
 *
 * Existing rows: their externalId values are Enable Banking entry_references
 * (verified against production: transaction_id was never sent), and the old
 * sync only stored booked rows, so they become settled BOOK rows. fingerprint
 * and valueDate stay null until the next sync sees them again.
 */
export class ReconcilingSync1796750706961 implements MigrationInterface {
  name = 'ReconcilingSync1796750706961'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transactions" RENAME COLUMN "externalId" TO "entryReference"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" ALTER COLUMN "entryReference" DROP NOT NULL`
    )

    await queryRunner.query(
      `ALTER TABLE "transactions" ADD "bankStatus" character varying`
    )
    await queryRunner.query(`UPDATE "transactions" SET "bankStatus" = 'BOOK'`)

    await queryRunner.query(
      `ALTER TABLE "transactions" ADD "fingerprint" character varying`
    )
    await queryRunner.query(`ALTER TABLE "transactions" ADD "valueDate" date`)
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD "transactionDate" date`
    )

    // The old sync stored booking_date (falling back to transaction_date) in "date".
    await queryRunner.query(`ALTER TABLE "transactions" ADD "bookingDate" date`)
    await queryRunner.query(
      `UPDATE "transactions" SET "bookingDate" = "date"::date`
    )

    await queryRunner.query(
      `ALTER TABLE "transactions" ADD "missingSince" TIMESTAMP`
    )

    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_transactions_account_entryReference" ON "transactions" ("accountId", "entryReference") WHERE "entryReference" IS NOT NULL`
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP COLUMN "transactionDate"`
    )

    await queryRunner.query(
      `DROP INDEX "UQ_transactions_account_entryReference"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP COLUMN "missingSince"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP COLUMN "bookingDate"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP COLUMN "valueDate"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP COLUMN "fingerprint"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP COLUMN "bankStatus"`
    )

    // Rows without a bank id can't satisfy the old NOT NULL; give them a placeholder instead of deleting them.
    await queryRunner.query(
      `UPDATE "transactions" SET "entryReference" = 'no-ref-' || "id" WHERE "entryReference" IS NULL`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" ALTER COLUMN "entryReference" SET NOT NULL`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" RENAME COLUMN "entryReference" TO "externalId"`
    )
  }
}
