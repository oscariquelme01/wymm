import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { TestContext } from 'src/test/test-context'
import { PushController } from './push.controller'
import { PushService } from '../application/push.service'
import { PushSender } from '../domain/push-sender.interface'
import { PushPayload, SubscriptionInput } from '../domain/push'
import { TypeORMPushSubscriptionsRepository } from './typeorm-push-subscriptions.repository'

/** Records what it sends; `failWith` answers an endpoint with a status code. */
class FakeSender implements PushSender {
  enabled = true
  publicKey: string | null = 'BPublicKey'
  sent: Array<{ endpoint: string; payload: PushPayload }> = []
  failWith = new Map<string, number>()

  send(subscription: SubscriptionInput, payload: PushPayload) {
    const status = this.failWith.get(subscription.endpoint)
    if (status) {
      return Promise.reject(
        Object.assign(new Error(`push service: ${status}`), {
          statusCode: status,
        })
      )
    }
    this.sent.push({ endpoint: subscription.endpoint, payload })
    return Promise.resolve()
  }
}

describe('PushController (Postgres, fake sender)', () => {
  let ctx: TestContext
  let app: INestApplication<App>
  let sender: FakeSender
  const http = () => request(app.getHttpServer())
  const subscription = (endpoint: string, auth = 'auth') => ({
    endpoint,
    keys: { p256dh: 'p256dh', auth },
  })
  const stored = () =>
    ctx.dataSource
      .getRepository<{ endpoint: string; auth: string }>('pushSubscriptions')
      .find({ order: { endpoint: 'ASC' } })

  beforeAll(async () => {
    ctx = await TestContext.create()
    sender = new FakeSender()
    const moduleRef = await Test.createTestingModule({
      controllers: [PushController],
      providers: [
        {
          provide: PushService,
          useValue: new PushService(
            sender,
            new TypeORMPushSubscriptionsRepository(ctx.dataSource)
          ),
        },
      ],
    }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
  }, 120_000)

  afterAll(async () => {
    await app?.close()
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    sender.enabled = true
    sender.publicKey = 'BPublicKey'
    sender.sent = []
    sender.failWith.clear()
  })

  it('answers the public key, or 503 when push is not configured', async () => {
    expect((await http().get('/push/public-key').expect(200)).body).toEqual({
      publicKey: 'BPublicKey',
    })
    sender.enabled = false
    sender.publicKey = null
    const body = (await http().get('/push/public-key').expect(503)).body as {
      message: string
    }
    expect(body.message).toContain('VAPID')
    await http().post('/push/test').expect(503)
  })

  it('subscribing again with the same endpoint updates it', async () => {
    await http()
      .post('/push/subscriptions')
      .send(subscription('https://push.example/a'))
      .expect(204)
    await http()
      .post('/push/subscriptions')
      .send(subscription('https://push.example/a', 'new-auth'))
      .expect(204)
    expect(await stored()).toMatchObject([
      { endpoint: 'https://push.example/a', auth: 'new-auth' },
    ])
  })

  it('unsubscribing is idempotent', async () => {
    await http()
      .post('/push/subscriptions')
      .send(subscription('https://push.example/a'))
      .expect(204)
    for (let i = 0; i < 2; i++) {
      await http()
        .delete('/push/subscriptions')
        .send({ endpoint: 'https://push.example/a' })
        .expect(204)
    }
    expect(await stored()).toEqual([])
  })

  it('rejects bad bodies', async () => {
    for (const body of [
      {},
      { endpoint: 'http://push.example/a', keys: { p256dh: 'p', auth: 'a' } },
      { endpoint: 'https://push.example/a', keys: { p256dh: '', auth: 'a' } },
      { endpoint: 'https://push.example/a' },
    ]) {
      await http().post('/push/subscriptions').send(body).expect(400)
    }
    await http().delete('/push/subscriptions').send({}).expect(400)
    expect(await stored()).toEqual([])
  })

  it('the test sends to everyone; a gone subscription is removed, other failures kept', async () => {
    for (const name of ['a', 'gone', 'missing', 'flaky', 'z']) {
      await http()
        .post('/push/subscriptions')
        .send(subscription(`https://push.example/${name}`))
        .expect(204)
    }
    sender.failWith.set('https://push.example/gone', 410)
    sender.failWith.set('https://push.example/missing', 404)
    sender.failWith.set('https://push.example/flaky', 500)

    await http().post('/push/test').expect(204)
    expect(sender.sent.map((s) => s.endpoint).sort()).toEqual([
      'https://push.example/a',
      'https://push.example/z',
    ])
    expect(sender.sent[0].payload).toEqual({
      title: 'WIMM',
      body: 'Notifications are working.',
      url: '/',
    })
    expect((await stored()).map((s) => s.endpoint)).toEqual([
      'https://push.example/a',
      'https://push.example/flaky',
      'https://push.example/z',
    ])
  })
})
