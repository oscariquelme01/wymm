import { catchUpNotification, parseEndpoint, parseSubscription } from './push'

describe('push', () => {
  const keys = { p256dh: 'BNc...', auth: 'tBH...' }

  it('accepts a browser subscription with an https endpoint and both keys', () => {
    expect(
      parseSubscription({ endpoint: 'https://push.example/abc', keys })
    ).toEqual({
      subscription: {
        endpoint: 'https://push.example/abc',
        p256dh: 'BNc...',
        auth: 'tBH...',
      },
    })
  })

  it('rejects other endpoints and missing keys', () => {
    for (const body of [
      null,
      {},
      { endpoint: 'http://push.example/abc', keys },
      { endpoint: 'not a url', keys },
      { endpoint: 3, keys },
      { endpoint: 'https://push.example/abc' },
      { endpoint: 'https://push.example/abc', keys: { p256dh: 'x' } },
      {
        endpoint: 'https://push.example/abc',
        keys: { p256dh: ' ', auth: 'y' },
      },
    ]) {
      expect(parseSubscription(body)).toHaveProperty('error')
    }
    expect(parseEndpoint({ endpoint: 'https://push.example/abc' })).toBe(
      'https://push.example/abc'
    )
    expect(parseEndpoint({})).toBeNull()
  })

  it('the catch-up notification opens Catch up', () => {
    expect(catchUpNotification(1)).toEqual({
      title: 'WIMM',
      body: '1 to catch up',
      url: '/catch-up',
    })
    expect(catchUpNotification(12).body).toBe('12 to catch up')
  })
})
