import { Module } from '@nestjs/common'
import { ActivityController } from './infrastructure/activity.controller'
import { ActivityService } from './application/activity.service'
import { ACTIVITY_READ_MODEL } from './domain/activity-read-model.interface'
import { TypeOrmActivityReadModel } from './infrastructure/typeorm-activity-read-model'

@Module({
  controllers: [ActivityController],
  providers: [
    ActivityService,
    { provide: ACTIVITY_READ_MODEL, useClass: TypeOrmActivityReadModel },
  ],
})
export class ActivityModule {}
