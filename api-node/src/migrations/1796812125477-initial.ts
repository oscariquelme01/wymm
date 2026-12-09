import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * The whole schema in one migration (squashed for the 2027 fresh database).
 * Edit this file directly until the cutover; after it, add new migrations.
 */
export class Initial1796812125477 implements MigrationInterface {
  name = 'Initial1796812125477'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`)
    await queryRunner.query(
      `CREATE TYPE "public"."transactions_type_enum" AS ENUM('EXPENSE', 'INCOME', 'TRANSFER')`
    )
    await queryRunner.query(
      `CREATE TABLE "transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "version" integer, "amount" numeric NOT NULL, "currency" character varying NOT NULL, "date" TIMESTAMP NOT NULL, "type" "public"."transactions_type_enum" NOT NULL, "description" character varying NOT NULL, "entryReference" character varying, "bankStatus" character varying, "fingerprint" character varying, "valueDate" date, "bookingDate" date, "transactionDate" date, "missingSince" TIMESTAMP, "creditorName" character varying, "debtorName" character varying, "transferGroupId" character varying, "accountId" uuid, CONSTRAINT "PK_a219afd8dd77ed80f5a862f1db9" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_transactions_account_entryReference" ON "transactions" ("accountId", "entryReference") WHERE "entryReference" IS NOT NULL`
    )
    await queryRunner.query(
      `CREATE TYPE "public"."transactionsCategorization_source_enum" AS ENUM('user_overrides', 'ml_model')`
    )
    await queryRunner.query(
      `CREATE TABLE "transactionsCategorization" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "version" integer, "source" "public"."transactionsCategorization_source_enum" NOT NULL, "confidence" character varying, "reasoning" character varying, "transactionId" uuid, "categoryId" uuid, CONSTRAINT "REL_a29bf594ebe0eb039347bdcaed" UNIQUE ("transactionId"), CONSTRAINT "PK_9713c742e0f5670d169c4b9e004" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE TABLE "sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "version" integer, "expiresAt" TIMESTAMP NOT NULL, "sessionId" character varying NOT NULL, CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "version" integer, "name" character varying NOT NULL, "parentId" character varying, CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `CREATE TYPE "public"."accounts_type_enum" AS ENUM('wants', 'needs', 'investments')`
    )
    await queryRunner.query(
      `CREATE TABLE "accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "version" integer, "name" character varying NOT NULL, "currency" character varying NOT NULL, "type" "public"."accounts_type_enum" NOT NULL, "institution" character varying NOT NULL, "balance" numeric NOT NULL, "externalId" character varying NOT NULL, "iban" character varying NOT NULL, "sessionId" uuid, CONSTRAINT "PK_5a7a02c20412299d198e097a8fe" PRIMARY KEY ("id"))`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" ADD CONSTRAINT "FK_26d8aec71ae9efbe468043cd2b9" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "transactionsCategorization" ADD CONSTRAINT "FK_a29bf594ebe0eb039347bdcaed2" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "transactionsCategorization" ADD CONSTRAINT "FK_421acfccf56aed585e34c1db017" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "FK_c9e9e141dd219e2c9da52e2b87c" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT "FK_c9e9e141dd219e2c9da52e2b87c"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactionsCategorization" DROP CONSTRAINT "FK_421acfccf56aed585e34c1db017"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactionsCategorization" DROP CONSTRAINT "FK_a29bf594ebe0eb039347bdcaed2"`
    )
    await queryRunner.query(
      `ALTER TABLE "transactions" DROP CONSTRAINT "FK_26d8aec71ae9efbe468043cd2b9"`
    )
    await queryRunner.query(`DROP TABLE "accounts"`)
    await queryRunner.query(`DROP TYPE "public"."accounts_type_enum"`)
    await queryRunner.query(`DROP TABLE "categories"`)
    await queryRunner.query(`DROP TABLE "sessions"`)
    await queryRunner.query(`DROP TABLE "transactionsCategorization"`)
    await queryRunner.query(
      `DROP TYPE "public"."transactionsCategorization_source_enum"`
    )
    await queryRunner.query(
      `DROP INDEX "public"."UQ_transactions_account_entryReference"`
    )
    await queryRunner.query(`DROP TABLE "transactions"`)
    await queryRunner.query(`DROP TYPE "public"."transactions_type_enum"`)
  }
}
