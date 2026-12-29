import { z } from 'zod'
import { fetchValidatedJson, sendCommand } from '@shared/api'
import { deletePushSubscriptionMock, getPushPublicKeyMock, savePushSubscriptionMock, sendTestPushMock } from './push.mock'

const publicKeySchema = z.object({ publicKey: z.string().min(1) })

/** The server's VAPID public key (base64url). */
export async function getPushPublicKey(): Promise<string> {
  if (import.meta.env.MODE === 'mock') return getPushPublicKeyMock()
  return (await fetchValidatedJson('/push/public-key', publicKeySchema)).publicKey
}

/** Where to push to: `PushSubscription.toJSON()`. */
export function savePushSubscription(subscription: PushSubscriptionJSON): Promise<void> {
  if (import.meta.env.MODE === 'mock') return savePushSubscriptionMock()
  return sendCommand('/push/subscriptions', 'POST', subscription)
}

export function deletePushSubscription(endpoint: string): Promise<void> {
  if (import.meta.env.MODE === 'mock') return deletePushSubscriptionMock()
  return sendCommand('/push/subscriptions', 'DELETE', { endpoint })
}

/** A test notification to every subscribed device. */
export function sendTestPush(): Promise<void> {
  if (import.meta.env.MODE === 'mock') return sendTestPushMock()
  return sendCommand('/push/test', 'POST')
}
