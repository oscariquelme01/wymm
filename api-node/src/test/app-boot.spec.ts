// jose is ESM-only (Jest can't load it); booting never signs a request.
jest.mock('jose', () => ({ SignJWT: jest.fn() }))

import { PostgreSqlContainer } from '@testcontainers/postgresql'
import { generateKeyPairSync } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'

/**
 * Boots the real AppModule against an empty Postgres: catches dependency
 * injection mistakes (a provider or module import missing), which the type
 * checker and the unit tests don't see.
 */
it('the whole application boots and maps its routes', async () => {
  const container = await new PostgreSqlContainer('postgres:14').start()
  let app: INestApplication | undefined
  try {
    Object.assign(process.env, {
      PORT: '0',
      FRONTEND_URL: 'http://localhost',
      DB_HOST: container.getHost(),
      DB_PORT: String(container.getPort()),
      DB_NAME: container.getDatabase(),
      DB_USERNAME: container.getUsername(),
      DB_PASSWORD: container.getPassword(),
      ENABLE_BANKING_APP_ID: 'test-app',
      ENABLE_BANKING_REDIRECT_URL: 'http://localhost/callback',
      ENABLE_BANKING_PRIVATE_KEY: generateKeyPairSync('rsa', {
        modulusLength: 2048,
      }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
    })
    // Imported after the env is set: config is read at import time.
    const { NestFactory } =
      jest.requireActual<typeof import('@nestjs/core')>('@nestjs/core')
    const { AppModule } =
      jest.requireActual<typeof import('src/app.module')>('src/app.module')
    app = await NestFactory.create(AppModule, {
      logger: false,
      abortOnError: false, // throw on DI errors instead of exiting
    })
    await app.init()

    type Layer = { route?: { path: string } }
    const express = app.getHttpAdapter().getInstance() as {
      router?: { stack: Layer[] } // Express 5
      _router?: { stack: Layer[] } // Express 4
    }
    const routes = (express.router ?? express._router)!.stack.flatMap(
      (layer) => (layer.route ? [layer.route.path] : [])
    )
    expect(routes).not.toContain('/transactions') // listing moved to /activity
    expect(routes).toEqual(
      expect.arrayContaining([
        '/transactions/:id',
        '/groups',
        '/groups/:id',
        '/categories',
        '/accounts',
        '/accounts/:id',
        '/analytics/summary',
        '/analytics/timeseries',
        '/push/public-key',
        '/push/subscriptions',
        '/push/test',
        '/treasury',
        '/treasury/entries',
        '/treasury/adjustments',
        '/activity',
        '/activity/:id',
        '/catch-up',
        '/catch-up/count',
        '/catch-up/:id/payback-candidates',
        '/catch-up/:id/resolve',
        '/catch-up/:id/undo',
      ])
    )
  } finally {
    await app?.close()
    await container.stop()
  }
}, 120_000)
