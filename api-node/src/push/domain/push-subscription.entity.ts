import BaseModel from 'src/db/domain/base.entity'

/** A browser that asked for notifications (the Web Push subscription). */
export interface PushSubscription extends BaseModel {
  /** The push service URL; identifies the subscription. */
  endpoint: string
  p256dh: string
  auth: string
}
