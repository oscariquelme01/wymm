import { describe, expect, it } from 'vitest'
import { pushSupport, urlBase64ToUint8Array } from '@shared/lib/push'
import { readPushMessage } from '@shared/lib/push-message'

type Env = Parameters<typeof pushSupport>[0]

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'

function env({ userAgent = mac, platform = 'MacIntel', maxTouchPoints = 0, standalone = false, push = true, notifications = true } = {}): Env {
  const window = {
    matchMedia: (query: string) => ({ matches: standalone && query === '(display-mode: standalone)' }),
    ...(push ? { PushManager: class {} } : {}),
    ...(notifications ? { Notification: class {} } : {}),
  }
  const navigator = { userAgent, platform, maxTouchPoints, ...(push ? { serviceWorker: {} } : {}) }
  return { navigator, window } as unknown as Env
}

describe('pushSupport', () => {
  it('is supported with a service worker, PushManager and Notification', () => {
    expect(pushSupport(env())).toBe('supported')
    expect(pushSupport(env({ notifications: false }))).toBe('unsupported')
    expect(pushSupport(env({ push: false }))).toBe('unsupported')
  })

  it('asks iPhones and iPads in Safari to add WIMM to the Home Screen first', () => {
    expect(pushSupport(env({ userAgent: iphone, platform: 'iPhone', push: false, notifications: false }))).toBe('ios-install')
    // iPadOS says it's a Mac; the touch screen gives it away.
    expect(pushSupport(env({ maxTouchPoints: 5, push: false, notifications: false }))).toBe('ios-install')
    expect(pushSupport(env({ userAgent: iphone, platform: 'iPhone', standalone: true }))).toBe('supported')
    expect(pushSupport(env({ userAgent: iphone, platform: 'iPhone', standalone: true, push: false }))).toBe('unsupported')
  })

  it('needs only notifications when asked so (mock mode)', () => {
    expect(pushSupport(env({ push: false }), { needsServiceWorker: false })).toBe('supported')
  })
})

describe('urlBase64ToUint8Array', () => {
  it('decodes base64url, padding or not', () => {
    expect([...urlBase64ToUint8Array('-_8')]).toEqual([0xfb, 0xff])
    expect([...urlBase64ToUint8Array('AQID')]).toEqual([1, 2, 3])
    expect([...urlBase64ToUint8Array('AQ')]).toEqual([1])
    const key = urlBase64ToUint8Array('BAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0-P0A')
    expect(key).toHaveLength(65)
    expect(key[0]).toBe(4)
  })
})

describe('readPushMessage', () => {
  const origin = 'https://wimm.example'
  it('reads title, body and url, keeping url on this origin', () => {
    expect(readPushMessage('{"title":"3 to catch up","body":"Mercadona, Renfe…","url":"/catch-up"}', origin)).toEqual({ title: '3 to catch up', body: 'Mercadona, Renfe…', url: '/catch-up' })
    expect(readPushMessage('{"title":"x","url":"https://evil.example/phish"}', origin).url).toBe('/')
    expect(readPushMessage(`{"url":"${origin}/treasury?x=1"}`, origin)).toEqual({ title: 'Where is my Money', body: '', url: '/treasury?x=1' })
  })

  it('still shows something for an empty or plain-text push', () => {
    expect(readPushMessage(null, origin)).toEqual({ title: 'Where is my Money', body: '', url: '/' })
    expect(readPushMessage('Hello', origin)).toEqual({ title: 'Where is my Money', body: 'Hello', url: '/' })
  })
})
