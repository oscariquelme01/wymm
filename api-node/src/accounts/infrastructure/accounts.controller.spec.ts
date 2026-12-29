import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { TestContext } from 'src/test/test-context'
import { AccountsController } from './accounts.controller'
import SyncAccountsUseCase from '../application/sync-accounts.use-case'
import { GetAccountsUseCase } from '../application/get-accounts.use-case'
import { DeleteAccountUseCase } from '../application/delete-account.use-case'
import { UpdateAccountUseCase } from '../application/update-account.use-case'
import { ACCOUNTS_REPOSITORY } from '../domain/accounts.repository.interface'
import { TaxDetailsService } from 'src/transactions/application/tax-details.service'
import { taxDetailsServiceFor } from 'src/test/services'

/** GET and PATCH /accounts over HTTP, against Postgres (sync is stubbed). */
describe('AccountsController (Postgres)', () => {
  let ctx: TestContext
  let app: INestApplication<App>
  const http = () => request(app.getHttpServer())

  beforeAll(async () => {
    ctx = await TestContext.create()
    const moduleRef = await Test.createTestingModule({
      controllers: [AccountsController],
      providers: [
        GetAccountsUseCase,
        UpdateAccountUseCase,
        DeleteAccountUseCase,
        { provide: SyncAccountsUseCase, useValue: {} },
        { provide: ACCOUNTS_REPOSITORY, useValue: ctx.accounts },
        { provide: TaxDetailsService, useValue: taxDetailsServiceFor(ctx) },
      ],
    }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
  }, 120_000)

  afterAll(async () => {
    await app?.close()
    await ctx?.destroy()
  })

  beforeEach(() => ctx.clean())

  it('lists accounts with only the public fields, balance as a number', async () => {
    const account = await ctx.seedAccount({
      name: 'Checking',
      institution: 'Santander',
      iban: 'ES9121000418450200051332',
      balance: 1234.56,
      role: 'needs',
    })
    const card = await ctx.seedAccount({ name: 'Card', iban: null })
    const body: unknown = (await http().get('/accounts').expect(200)).body
    expect(body).toEqual(
      expect.arrayContaining([
        {
          id: account.id,
          name: 'Checking',
          institution: 'Santander',
          iban: 'ES9121000418450200051332',
          role: 'needs',
          balance: 1234.56,
          currency: 'EUR',
          available: null,
        },
        expect.objectContaining({ id: card.id, iban: null }),
      ])
    )
    expect(body).toHaveLength(2)
  })

  it("the Treasury account's available is its balance minus the tax reserves", async () => {
    const treasury = await ctx.seedAccount({ role: 'treasury', balance: 1000 })
    const other = await ctx.seedAccount({ role: 'needs', balance: 50 })
    const entries = ctx.dataSource.getRepository('taxEntries')
    await entries.save([
      { type: 'adjustment', tax: 'vat', amount: 100, date: '2026-11-01' },
      { type: 'adjustment', tax: 'irpf', amount: 200.5, date: '2026-11-01' },
    ])
    const body = (await http().get('/accounts').expect(200)).body as Array<{
      id: string
      available: number | null
    }>
    expect(body.find((a) => a.id === treasury.id)!.available).toBe(699.5)
    expect(body.find((a) => a.id === other.id)!.available).toBeNull()
  })

  it('updates the role and the name, and answers with the same shape', async () => {
    const account = await ctx.seedAccount({ name: 'Old', balance: 10 })
    const body: unknown = (
      await http()
        .patch(`/accounts/${account.id}`)
        .send({ role: 'wants', name: '  Fun money  ' })
        .expect(200)
    ).body
    expect(body).toEqual({
      id: account.id,
      name: 'Fun money',
      institution: 'Test Bank',
      iban: account.iban,
      role: 'wants',
      balance: 10,
      currency: 'EUR',
      available: null,
    })
    expect(await ctx.accounts.findOneBy({ id: account.id })).toMatchObject({
      name: 'Fun money',
      role: 'wants',
    })

    await http()
      .patch(`/accounts/${account.id}`)
      .send({ role: null })
      .expect(200)
    expect((await ctx.accounts.findOneBy({ id: account.id }))!.role).toBe(null)
  })

  it('rejects other fields, bad values and unknown ids', async () => {
    const account = await ctx.seedAccount()
    const patch = (body: object, id: string = account.id!) =>
      http().patch(`/accounts/${id}`).send(body)

    await patch({ iban: 'ES00' }).expect(400)
    await patch({ name: 'Ok', balance: 0 }).expect(400)
    await patch({ role: 'investments' }).expect(400)
    await patch({ name: '   ' }).expect(400)
    await patch({ name: 3 }).expect(400)
    await patch({ role: 'needs' }, 'not-a-uuid').expect(400)
    await patch(
      { role: 'needs' },
      '00000000-0000-0000-0000-000000000000'
    ).expect(404)
    expect(await ctx.accounts.findOneBy({ id: account.id })).toMatchObject({
      iban: account.iban,
      balance: 1000,
      role: null,
    })
  })

  it('allows only one treasury account', async () => {
    const first = await ctx.seedAccount({ name: 'Treasury' })
    const second = await ctx.seedAccount({ name: 'Other' })

    await http()
      .patch(`/accounts/${first.id}`)
      .send({ role: 'treasury' })
      .expect(200)
    // Setting it again on the same account is fine.
    await http()
      .patch(`/accounts/${first.id}`)
      .send({ role: 'treasury' })
      .expect(200)

    const body: unknown = (
      await http()
        .patch(`/accounts/${second.id}`)
        .send({ role: 'treasury' })
        .expect(409)
    ).body
    expect((body as { message: string }).message).toContain(
      '"Treasury" is already the treasury account'
    )

    // The database enforces it too.
    await expect(
      ctx.accounts.update({ id: second.id }, { role: 'treasury' })
    ).rejects.toThrow(/UQ_accounts_treasury/)

    await http()
      .patch(`/accounts/${first.id}`)
      .send({ role: 'needs' })
      .expect(200)
    await http()
      .patch(`/accounts/${second.id}`)
      .send({ role: 'treasury' })
      .expect(200)
  })
})
