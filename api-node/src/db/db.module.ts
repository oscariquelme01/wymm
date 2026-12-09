import { Module } from '@nestjs/common'
import { TRANSACTION_MANAGER } from './domain/transaction-manager.interface'
import { TypeOrmTransactionManager } from './infrastructure/typeorm-transaction-manager'
import { UNIT_OF_WORK } from './domain/unit-of-work.interface'
import { TypeOrmUnitOfWork } from './infrastructure/typeorm-unit-of-work'

@Module({
  providers: [
    {
      provide: TRANSACTION_MANAGER,
      useClass: TypeOrmTransactionManager,
    },
    {
      provide: UNIT_OF_WORK,
      useClass: TypeOrmUnitOfWork,
    },
  ],
  exports: [TRANSACTION_MANAGER, UNIT_OF_WORK],
})
export class DbModule {}
