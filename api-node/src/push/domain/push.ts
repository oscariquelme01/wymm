import { PushSubscription } from './push-subscription.entity'

/** What the service worker shows. `url` opens on click. */
export type PushPayload = { title: string; body: string; url: string }

export type SubscriptionInput = Pick<
  PushSubscription,
  'endpoint' | 'p256dh' | 'auth'
>

export const TEST_NOTIFICATION: PushPayload = {
  title: 'WIMM',
  body: 'Notifications are working.',
  url: '/',
}

/** Sent after a sync that brought new transactions, while items wait. */
export function catchUpNotification(count: number): PushPayload {
  return { title: 'WIMM', body: `${count} to catch up`, url: '/catch-up' }
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

const filled = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== ''

/** Body: { endpoint, keys: { p256dh, auth } }, as the browser's PushSubscription.toJSON(). */
export function parseSubscription(
  body: unknown
): { error: string } | { subscription: SubscriptionInput } {
  const { endpoint, keys } = (body ?? {}) as Record<string, unknown>
  if (!isHttpsUrl(endpoint)) return { error: 'endpoint must be an https URL' }
  const { p256dh, auth } = (keys ?? {}) as Record<string, unknown>
  if (!filled(p256dh) || !filled(auth)) {
    return { error: 'keys must have p256dh and auth' }
  }
  return { subscription: { endpoint, p256dh, auth } }
}

/** Body: { endpoint }. */
export function parseEndpoint(body: unknown): string | null {
  const { endpoint } = (body ?? {}) as Record<string, unknown>
  return filled(endpoint) ? endpoint : null
}
