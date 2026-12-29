// Web Push in the browser: whether it can work here, and the bits of the protocol the app and the
// service worker share. No state: the subscription lives in the browser's PushManager.

/** `ios-install`: iOS/iPadOS Safari only gets push once WIMM is on the Home Screen. */
export type PushSupport = 'supported' | 'ios-install' | 'unsupported'

type Env = { navigator: Navigator; window: Window }

const defaultEnv = (): Env => ({ navigator, window })

/** iPhone, iPod, or an iPad (which says it's a Mac, but has a touch screen). */
export function isIos({ navigator: nav }: Env = defaultEnv()): boolean {
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}

/** Running as the installed app (its own window), not a browser tab. */
export function isStandalone({ navigator: nav, window: win }: Env = defaultEnv()): boolean {
  return win.matchMedia?.('(display-mode: standalone)').matches === true || (nav as Navigator & { standalone?: boolean }).standalone === true
}

/**
 * Whether push can be turned on here. `needsServiceWorker: false` asks only about notifications
 * (mock mode shows them without push).
 */
export function pushSupport(env: Env = defaultEnv(), { needsServiceWorker = true } = {}): PushSupport {
  const notifications = 'Notification' in env.window
  const push = 'serviceWorker' in env.navigator && 'PushManager' in env.window
  if (notifications && (push || !needsServiceWorker)) return 'supported'
  return isIos(env) && !isStandalone(env) ? 'ios-install' : 'unsupported'
}

/** A VAPID public key (base64url, as the API gives it) as `pushManager.subscribe` wants it. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index)
  return bytes
}
