import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { PushSubscription } from '../domain/push-subscription.entity'
import { PushSubscriptionsRepository } from '../domain/push-subscriptions.repository.interface'
import { SubscriptionInput } from '../domain/push'

export class TypeORMPushSubscriptionsRepository
  extends TypeORMBaseRepository<PushSubscription>
  implements PushSubscriptionsRepository
{
  protected module = APP_MODULES.PUSH_SUBSCRIPTIONS

  async upsertByEndpoint(subscription: SubscriptionInput): Promise<void> {
    await this.repository().upsert(subscription, {
      conflictPaths: ['endpoint'],
    })
  }
}
