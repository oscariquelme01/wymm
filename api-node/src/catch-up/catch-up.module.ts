import { Module } from '@nestjs/common'
import { CatchUpController } from './infrastructure/catch-up.controller'
import { CatchUpService } from './application/catch-up.service'
import { CATCH_UP_READ_MODEL } from './domain/catch-up-read-model.interface'
import { TypeOrmCatchUpReadModel } from './infrastructure/typeorm-catch-up-read-model'

@Module({
  controllers: [CatchUpController],
  providers: [
    CatchUpService,
    { provide: CATCH_UP_READ_MODEL, useClass: TypeOrmCatchUpReadModel },
  ],
})
export class CatchUpModule {}
