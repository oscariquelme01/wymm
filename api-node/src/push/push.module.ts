import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { PushController } from './infrastructure/push.controller'
import { PushService } from './application/push.service'
import PushSubscriptionsSchema from './infrastructure/typeorm-push-subscriptions.schema'
import { PUSH_SUBSCRIPTIONS_REPOSITORY } from './domain/push-subscriptions.repository.interface'
import { TypeORMPushSubscriptionsRepository } from './infrastructure/typeorm-push-subscriptions.repository'
import { PUSH_SENDER } from './domain/push-sender.interface'
import { WebPushSender } from './infrastructure/web-push-sender.adapter'

@Module({
  imports: [TypeOrmModule.forFeature([PushSubscriptionsSchema])],
  controllers: [PushController],
  providers: [
    PushService,
    { provide: PUSH_SENDER, useClass: WebPushSender },
    {
      provide: PUSH_SUBSCRIPTIONS_REPOSITORY,
      useClass: TypeORMPushSubscriptionsRepository,
    },
  ],
  exports: [PushService],
})
export class PushModule {}
