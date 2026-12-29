import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { PushSubscription } from './push-subscription.entity'
import { SubscriptionInput } from './push'

export const PUSH_SUBSCRIPTIONS_REPOSITORY = 'PUSH_SUBSCRIPTIONS_REPOSITORY'

export interface PushSubscriptionsRepository extends BaseRepository<PushSubscription> {
  /** Inserts, or updates the keys of the subscription with this endpoint. */
  upsertByEndpoint(subscription: SubscriptionInput): Promise<void>
}
