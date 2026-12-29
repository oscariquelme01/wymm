import { PushPayload, SubscriptionInput } from './push'

export const PUSH_SENDER = 'PUSH_SENDER'

/** Delivers one notification (Web Push with VAPID). */
export interface PushSender {
  /** False when VAPID isn't configured: nothing can be sent. */
  readonly enabled: boolean
  /** The VAPID public key (base64url); null when disabled. */
  readonly publicKey: string | null
  /**
   * Rejects on failure; `statusCode` is the push service's answer when it
   * gave one (404/410: the subscription is gone).
   */
  send(subscription: SubscriptionInput, payload: PushPayload): Promise<void>
}
