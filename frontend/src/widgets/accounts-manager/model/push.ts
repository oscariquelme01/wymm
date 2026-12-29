import { useEffect, useState } from 'react'
import { errorMessage } from '@shared/api'
import { pushSupport, urlBase64ToUint8Array } from '@shared/lib/push'
import { deletePushSubscription, getPushPublicKey, savePushSubscription, sendTestPush } from '../api/push'
import { mockBrowserSubscribe, mockBrowserSubscription } from '../api/push.mock'

export type PushStatus = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on'

type Subscription = { endpoint: string; unsubscribe: () => Promise<boolean> }

/** The worker vite-plugin-pwa registered (only in a build, or with `PWA_DEV=true`). */
async function registration(): Promise<ServiceWorkerRegistration> {
  const found = await navigator.serviceWorker.getRegistration()
  if (!found) throw new Error('The app’s service worker isn’t running here. Try the built app.')
  return found
}

/** This browser's push subscription, from the PushManager (the only place it's kept). */
async function currentSubscription(): Promise<Subscription | null> {
  if (import.meta.env.MODE === 'mock') return mockBrowserSubscription()
  const found = await navigator.serviceWorker.getRegistration()
  return (await found?.pushManager.getSubscription()) ?? null
}

async function subscribe(publicKey: string): Promise<{ json: PushSubscriptionJSON; undo: () => Promise<unknown> }> {
  if (import.meta.env.MODE === 'mock') return { json: mockBrowserSubscribe(), undo: async () => mockBrowserSubscription()?.unsubscribe() }
  const subscription = await (await registration()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
  return { json: subscription.toJSON(), undo: () => subscription.unsubscribe() }
}

const support = () => pushSupport(undefined, { needsServiceWorker: import.meta.env.MODE !== 'mock' })

/** Where push stands in this browser, and turning it on and off. */
export function usePush() {
  // What's known at once; only the subscription itself needs asking for.
  const [status, setStatus] = useState<PushStatus>(() => {
    const supported = support()
    if (supported !== 'supported') return supported
    return Notification.permission === 'denied' ? 'denied' : 'checking'
  })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const checking = status === 'checking'

  useEffect(() => {
    if (!checking) return
    let cancelled = false
    void currentSubscription().catch(() => null).then((subscription) => {
      if (!cancelled) setStatus(subscription && Notification.permission === 'granted' ? 'on' : 'off')
    })
    return () => {
      cancelled = true
    }
  }, [checking])

  const run = async (action: () => Promise<void>) => {
    setPending(true)
    setError(null)
    setSent(false)
    try {
      await action()
    } catch (failure) {
      console.error(failure)
      setError(errorMessage(failure))
    } finally {
      setPending(false)
    }
  }

  const turnOn = () => run(async () => {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return setStatus(permission === 'denied' ? 'denied' : 'off')
    const { json, undo } = await subscribe(await getPushPublicKey())
    try {
      await savePushSubscription(json)
    } catch (failure) {
      // The server doesn't know it: don't leave the browser subscribed.
      await undo().catch(() => null)
      throw failure
    }
    setStatus('on')
  })

  const turnOff = () => run(async () => {
    const subscription = await currentSubscription()
    if (subscription) {
      await deletePushSubscription(subscription.endpoint)
      await subscription.unsubscribe()
    }
    setStatus('off')
  })

  const test = () => run(async () => {
    await sendTestPush()
    setSent(true)
  })

  return { status, pending, error, sent, turnOn, turnOff, test }
}
