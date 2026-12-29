import { Injectable, Logger } from '@nestjs/common'
import webpush from 'web-push'
import { env } from 'src/config/env'
import { PushSender } from '../domain/push-sender.interface'
import { PushPayload, SubscriptionInput } from '../domain/push'

/** Web Push with VAPID (the `web-push` package). */
@Injectable()
export class WebPushSender implements PushSender {
  private readonly logger = new Logger(WebPushSender.name)
  readonly enabled: boolean
  readonly publicKey: string | null

  constructor() {
    const { vapidPublicKey, vapidPrivateKey, vapidSubject } = env.push
    let enabled = false
    if (vapidPublicKey && vapidPrivateKey && vapidSubject) {
      try {
        webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)
        enabled = true
      } catch (e) {
        this.logger.warn(
          `Invalid VAPID settings, push notifications are disabled: ${e instanceof Error ? e.message : String(e)}`
        )
      }
    } else {
      this.logger.warn(
        'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY or VAPID_SUBJECT is not set: push notifications are disabled'
      )
    }
    this.enabled = enabled
    this.publicKey = enabled ? vapidPublicKey : null
  }

  async send(
    subscription: SubscriptionInput,
    payload: PushPayload
  ): Promise<void> {
    // WebPushError carries the push service's statusCode.
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload)
    )
  }
}
