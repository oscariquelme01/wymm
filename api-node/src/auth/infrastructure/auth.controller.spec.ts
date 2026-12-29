jest.mock('src/config/env', () => ({
  env: { frontend: { url: 'http://front.test/' } },
}))

import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { TestContext } from 'src/test/test-context'
import { AuthController } from './auth.controller'
import StartBankAuthUseCase from '../application/start-bank-auth.use-case'
import AuthorizeBankUseCase from '../application/authorize-bank.use-case'
import { PendingAuthStates } from '../application/pending-auth-states'
import {
  AccountData,
  BANKING_PROVIDER,
} from 'src/banking/domain/IBanking-provider.interface'
import { ACCOUNTS_REPOSITORY } from 'src/accounts/domain/accounts.repository.interface'
import { SESSIONS_REPOSITORY } from 'src/sessions/domain/sessions.repository.interface'
import { TypeORMSessionsRepository } from 'src/sessions/infrastructure/typeorm-sessions.repository'

/** A fake bank: remembers the state it was given, returns `accounts` on authorize. */
class FakeBank {
  started: Array<{ name: string; country: string; state: string }> = []
  accounts: AccountData[] = []
  sessions = 0

  startBankAuth(name: string, country: string, state: string) {
    this.started.push({ name, country, state })
    return Promise.resolve(`https://bank.test/login?state=${state}`)
  }

  authorizeSession() {
    this.sessions++
    return Promise.resolve({
      sessionId: `session-${this.sessions}`,
      validUntil: new Date('2027-03-01T00:00:00Z'),
      accountsData: this.accounts,
    })
  }
}

/** Connecting a bank over HTTP, against Postgres (the bank is faked). */
describe('AuthController (Postgres, fake bank)', () => {
  let ctx: TestContext
  let app: INestApplication<App>
  let bank: FakeBank
  const http = () => request(app.getHttpServer())

  beforeAll(async () => {
    ctx = await TestContext.create()
    bank = new FakeBank()
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        StartBankAuthUseCase,
        AuthorizeBankUseCase,
        PendingAuthStates,
        { provide: BANKING_PROVIDER, useValue: bank },
        { provide: ACCOUNTS_REPOSITORY, useValue: ctx.accounts },
        {
          provide: SESSIONS_REPOSITORY,
          useValue: new TypeORMSessionsRepository(ctx.dataSource),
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
    bank.started = []
    bank.accounts = []
  })

  /** Starts a connection and returns the state the bank will send back. */
  const start = async () => {
    const body: unknown = (
      await http()
        .post('/auth/connect-account')
        .send({ institutionId: 'Santander', country: 'es' })
        .expect(201)
    ).body
    const { state } = bank.started.at(-1)!
    expect(body).toEqual({ url: `https://bank.test/login?state=${state}` })
    return state
  }
  const callback = (query: string) =>
    http().get(`/auth/connect-account/callback${query}`).expect(302)

  const account = (overrides: Partial<AccountData>): AccountData => ({
    id: 'uid',
    name: 'Cuenta',
    currency: 'EUR',
    iban: null,
    identificationHash: 'hash',
    institution: 'Santander',
    ...overrides,
  })

  it('connect-account returns { url }, with the bank name and uppercased country', async () => {
    await start()
    expect(bank.started[0]).toMatchObject({
      name: 'Santander',
      country: 'ES',
    })
  })

  it('connect-account validates its body', async () => {
    for (const body of [
      {},
      { institutionId: '', country: 'ES' },
      { institutionId: '  ', country: 'ES' },
      { institutionId: 3, country: 'ES' },
      { institutionId: 'Santander' },
      { institutionId: 'Santander', country: 'ESP' },
      { institutionId: 'Santander', country: 34 },
    ]) {
      await http().post('/auth/connect-account').send(body).expect(400)
    }
    expect(bank.started).toHaveLength(0)
  })

  it('the callback goes to the Accounts screen, or to it with ?error=connect', async () => {
    const state = await start()
    expect((await callback(`?code=abc&state=${state}`)).headers.location).toBe(
      'http://front.test/accounts'
    )

    // Each state works once; unknown states and missing codes fail.
    for (const query of [
      `?code=abc&state=${state}`,
      '?code=abc&state=forged',
      '?code=abc',
      `?error=access_denied&state=${await start()}`,
    ]) {
      expect((await callback(query)).headers.location).toBe(
        'http://front.test/accounts?error=connect'
      )
    }
    expect(bank.sessions).toBe(1)
  })

  it('stores accounts: IBAN or null, IBAN-less accounts kept apart', async () => {
    bank.accounts = [
      account({ id: 'u1', iban: 'ES9121000418450200051332', name: 'Nómina' }),
      account({ id: 'u2', identificationHash: 'card', name: 'Tarjeta' }),
      account({ id: 'u3', identificationHash: 'savings', name: 'Ahorro' }),
    ]
    await callback(`?code=abc&state=${await start()}`)

    const stored = await ctx.accounts.find({ order: { name: 'ASC' } })
    expect(
      stored.map(({ name, iban, externalId, institution }) => ({
        name,
        iban,
        externalId,
        institution,
      }))
    ).toEqual([
      {
        name: 'Ahorro',
        iban: null,
        externalId: 'u3',
        institution: 'Santander',
      },
      {
        name: 'Nómina',
        iban: 'ES9121000418450200051332',
        externalId: 'u1',
        institution: 'Santander',
      },
      {
        name: 'Tarjeta',
        iban: null,
        externalId: 'u2',
        institution: 'Santander',
      },
    ])
  })

  it('reconnecting updates the same rows (new uids and session), never the name', async () => {
    bank.accounts = [
      account({ id: 'u1', iban: 'ES9121000418450200051332', name: 'Nómina' }),
      account({ id: 'u2', identificationHash: 'card', name: 'Tarjeta' }),
    ]
    await callback(`?code=abc&state=${await start()}`)
    const before = await ctx.accounts.find({ relations: ['session'] })
    const card = before.find((a) => a.externalId === 'u2')!
    await ctx.accounts.update(
      { id: card.id },
      { name: 'My card', role: 'wants' }
    )

    // A new consent: every uid changes, and the bank renames the accounts.
    bank.accounts = [
      account({
        id: 'u1-new',
        iban: 'ES9121000418450200051332',
        name: 'CUENTA NOMINA',
      }),
      account({ id: 'u2-new', identificationHash: 'card', name: 'TARJETA' }),
    ]
    await callback(`?code=def&state=${await start()}`)

    const after = await ctx.accounts.find({ relations: ['session'] })
    expect(after).toHaveLength(2)
    const byId = (id: string) => after.find((a) => a.id === id)!
    expect(byId(card.id!)).toMatchObject({
      name: 'My card',
      role: 'wants',
      externalId: 'u2-new',
    })
    const nomina = before.find((a) => a.externalId === 'u1')!
    expect(byId(nomina.id!)).toMatchObject({
      name: 'Nómina',
      externalId: 'u1-new',
    })
    expect(byId(card.id!).session.id).not.toBe(card.session.id)
  })
})
