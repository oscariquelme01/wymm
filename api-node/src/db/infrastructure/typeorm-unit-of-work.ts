import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { UnitOfWork } from '../domain/unit-of-work.interface'
import { txContext } from './typeorm-transaction-context'

@Injectable()
export class TypeOrmUnitOfWork implements UnitOfWork {
  constructor(private readonly dataSource: DataSource) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    const outer = txContext.getStore()
    if (outer?.isTransactionActive) return fn()

    const queryRunner = this.dataSource.createQueryRunner()
    await queryRunner.connect()
    await queryRunner.startTransaction()
    try {
      const result = await txContext.run(queryRunner, fn)
      await queryRunner.commitTransaction()
      return result
    } catch (error) {
      await queryRunner.rollbackTransaction()
      throw error
    } finally {
      await queryRunner.release()
    }
  }
}
