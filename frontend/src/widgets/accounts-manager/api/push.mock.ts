import { mockDelay } from '@shared/api'

// Mocks of `push.ts` for `npm run dev:mock`: no service worker, no push service. Turning on just
// remembers it (until reload); the test is a local notification.

let endpoint: string | null = null

type MockSubscription = { endpoint: string; unsubscribe: () => Promise<boolean> }

/** Stands in for `pushManager.getSubscription()`. */
export function mockBrowserSubscription(): MockSubscription | null {
  return endpoint ? { endpoint, unsubscribe: async () => { endpoint = null; return true } } : null
}

/** Stands in for `pushManager.subscribe()`. */
export function mockBrowserSubscribe(): PushSubscriptionJSON {
  endpoint = 'https://push.example.invalid/wimm-mock'
  return { endpoint, keys: { p256dh: 'mock-p256dh', auth: 'mock-auth' } }
}

export async function getPushPublicKeyMock(): Promise<string> {
  await mockDelay(100)
  return 'BMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockMockM'
}

export async function savePushSubscriptionMock(): Promise<void> {
  await mockDelay(150)
}

export async function deletePushSubscriptionMock(): Promise<void> {
  await mockDelay(150)
}

export async function sendTestPushMock(): Promise<void> {
  await mockDelay(150)
  if (Notification.permission === 'granted') new Notification('Where is my Money', { body: 'Notifications work. (mock)', icon: '/pwa-192x192.png' })
}
