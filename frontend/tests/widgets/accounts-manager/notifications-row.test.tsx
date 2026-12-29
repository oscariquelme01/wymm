import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountsManager } from '@widgets/accounts-manager'
import { api } from '../../msw/handlers'
import { server } from '../../msw/server'

const endpoint = 'https://push.example/send/abc'

/** A browser with push: `Notification`, `PushManager`, and a registered service worker. */
function stubPush({ permission = 'default' as NotificationPermission, subscribed = false, answer = 'granted' as NotificationPermission } = {}) {
  const unsubscribe = vi.fn(async () => {
    subscription = null
    return true
  })
  const make = () => ({ endpoint, unsubscribe, toJSON: () => ({ endpoint, keys: { p256dh: 'p256', auth: 'secret' } }) })
  let subscription: ReturnType<typeof make> | null = subscribed ? make() : null
  const subscribe = vi.fn<(options: PushSubscriptionOptionsInit) => Promise<ReturnType<typeof make>>>(async () => (subscription = make()))
  const notification = Object.assign(vi.fn(), {
    permission,
    requestPermission: vi.fn(async () => {
      notification.permission = answer
      return answer
    }),
  })
  vi.stubGlobal('Notification', notification)
  vi.stubGlobal('PushManager', class {})
  const registration = { pushManager: { getSubscription: async () => subscription, subscribe } }
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64', maxTouchPoints: 0, serviceWorker: { getRegistration: async () => registration } })
  return { subscribe, unsubscribe, notification }
}

/** The push calls the API got, in order. */
function recordPush() {
  const calls: { method: string; path: string; body: unknown }[] = []
  server.events.on('request:start', async ({ request }) => {
    const path = new URL(request.url).pathname.replace(/^\/api/, '')
    if (!path.startsWith('/push')) return
    const text = await request.clone().text()
    calls.push({ method: request.method, path, body: text ? JSON.parse(text) : null })
  })
  return calls
}

afterEach(() => {
  server.events.removeAllListeners()
})

const row = () => screen.findByRole('region', { name: 'Notifications' })

describe('Notifications row', () => {
  it('says when this browser can’t do notifications', async () => {
    render(<AccountsManager />)
    expect(within(await row()).getByText('Notifications aren’t supported here')).toBeInTheDocument()
  })

  it('asks iPhone users in Safari to add WIMM to the Home Screen', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 })
    render(<AccountsManager />)
    expect(within(await row()).getByText('Add WIMM to your Home Screen to get notifications')).toBeInTheDocument()
  })

  it('says when the browser blocks them', async () => {
    stubPush({ permission: 'denied' })
    render(<AccountsManager />)
    expect(within(await row()).getByText('Blocked in your browser settings')).toBeInTheDocument()
  })

  it('turns on: asks permission, subscribes with the server’s key, sends the subscription', async () => {
    const user = userEvent.setup()
    const { subscribe, notification } = stubPush()
    const calls = recordPush()
    render(<AccountsManager />)
    await user.click(await within(await row()).findByRole('button', { name: 'Turn on' }))
    expect(await within(await row()).findByText('On')).toBeInTheDocument()
    expect(notification.requestPermission).toHaveBeenCalled()
    const options = subscribe.mock.calls[0]![0]
    expect(options.userVisibleOnly).toBe(true)
    expect(options.applicationServerKey).toHaveLength(65)
    expect(calls).toEqual([
      { method: 'GET', path: '/push/public-key', body: null },
      { method: 'POST', path: '/push/subscriptions', body: { endpoint, keys: { p256dh: 'p256', auth: 'secret' } } },
    ])
  })

  it('stays off when permission isn’t given, and shows blocked when it’s refused', async () => {
    const user = userEvent.setup()
    const { subscribe } = stubPush({ answer: 'denied' })
    render(<AccountsManager />)
    await user.click(await within(await row()).findByRole('button', { name: 'Turn on' }))
    expect(await within(await row()).findByText('Blocked in your browser settings')).toBeInTheDocument()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('undoes the browser subscription when the server can’t save it', async () => {
    const user = userEvent.setup()
    const { unsubscribe } = stubPush()
    server.use(http.post(api('/push/subscriptions'), () => HttpResponse.json({ message: 'Push isn’t set up on the server.' }, { status: 503 })))
    render(<AccountsManager />)
    await user.click(await within(await row()).findByRole('button', { name: 'Turn on' }))
    expect(await within(await row()).findByRole('alert')).toHaveTextContent('Push isn’t set up on the server.')
    expect(unsubscribe).toHaveBeenCalled()
    expect(within(await row()).getByRole('button', { name: 'Turn on' })).toBeInTheDocument()
  })

  it('when on: sends a test, and turns off (server first, then the browser)', async () => {
    const user = userEvent.setup()
    const { unsubscribe } = stubPush({ permission: 'granted', subscribed: true })
    const calls = recordPush()
    render(<AccountsManager />)
    await user.click(await within(await row()).findByRole('button', { name: 'Send a test' }))
    expect(await within(await row()).findByText('Sent. It should arrive in a moment.')).toBeInTheDocument()
    await user.click(within(await row()).getByRole('button', { name: 'Turn off' }))
    expect(await within(await row()).findByRole('button', { name: 'Turn on' })).toBeInTheDocument()
    expect(unsubscribe).toHaveBeenCalled()
    await waitFor(() => expect(calls).toEqual([
      { method: 'POST', path: '/push/test', body: null },
      { method: 'DELETE', path: '/push/subscriptions', body: { endpoint } },
    ]))
  })
})
