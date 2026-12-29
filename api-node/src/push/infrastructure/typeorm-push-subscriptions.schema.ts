import { EntitySchema } from 'typeorm'
import { APP_MODULES } from 'src/common/app-constants'
import BaseSchema from 'src/db/infrastructure/typeorm-base.schema'
import { PushSubscription } from '../domain/push-subscription.entity'

const PushSubscriptionsSchema = new EntitySchema<PushSubscription>({
  name: APP_MODULES.PUSH_SUBSCRIPTIONS,
  tableName: APP_MODULES.PUSH_SUBSCRIPTIONS,
  columns: {
    ...BaseSchema,
    endpoint: {
      type: String,
      unique: true,
    },
    p256dh: {
      type: String,
    },
    auth: {
      type: String,
    },
  },
})

export default PushSubscriptionsSchema
