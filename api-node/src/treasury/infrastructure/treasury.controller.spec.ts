import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { TestContext } from 'src/test/test-context'
import {
  taxDetailsServiceFor,
  updateTransactionUseCaseFor,
} from 'src/test/services'
import { TreasuryController } from './treasury.controller'
import { madridToday, TreasuryService } from '../application/treasury.service'
import { TransactionsController } from 'src/transactions/infrastructure/transactions.controller'
import { UpdateTransactionUseCase } from 'src/transactions/application/update-transaction.use-case'
import { ActivityController } from 'src/activity/infrastructure/activity.controller'
import { ActivityService } from 'src/activity/application/activity.service'
import { TypeOrmActivityReadModel } from 'src/activity/infrastructure/typeorm-activity-read-model'
import { TypeORMTaxEntriesRepository } from 'src/transactions/infrastructure/typeorm-tax-entries.repository'
import { TypeOrmAnalyticsReadModel } from 'src/analytics/infrastructure/typeorm-analytics-read-model'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { Account } from 'src/accounts/domain/account.entity'

/**
 * The Treasury over HTTP against Postgres, with the edits that write tax
 * entries (PATCH /transactions) and how Activity shows them.
 */
describe('TreasuryController (Postgres)', () => {
  let ctx: TestContext
  let app: INestApplication<App>
  const http = () => request(app.getHttpServer())
  const today = madridToday(new Date())
  const currentMonth = Number(today.slice(5, 7))
  const UNKNOWN = '00000000-0000-0000-0000-000000000000'

  beforeAll(async () => {
    ctx = await TestContext.create()
    const moduleRef = await Test.createTestingModule({
      controllers: [
        TreasuryController,
        TransactionsController,
        ActivityController,
      ],
      providers: [
        {
          provide: TreasuryService,
          useValue: new TreasuryService(
            ctx.accounts,
            new TypeORMTaxEntriesRepository(ctx.dataSource),
            taxDetailsServiceFor(ctx),
            new TypeOrmAnalyticsReadModel(ctx.dataSource),
            new TypeORMCategoriesRepository(ctx.dataSource)
          ),
        },
        {
          provide: UpdateTransactionUseCase,
          useValue: updateTransactionUseCaseFor(ctx),
        },
        {
          provide: ActivityService,
          useValue: new ActivityService(
            new TypeOrmActivityReadModel(ctx.dataSource)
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

  beforeEach(() => ctx.clean())

  const seed = async (
    account: Account,
    amount: number,
    extra: Record<string, unknown> = {}
  ) =>
    (
      await ctx.seedTransaction(account.id!, {
        amount,
        date: new Date(`${today}T12:00:00Z`),
        description: `BANK ${amount}`,
        ...extra,
      })
    ).id!
  const patch = (id: string, body: object) =>
    http().patch(`/transactions/${id}`).send(body)
  type View = {
    reserves: { vat: number; irpf: number }
    available: number | null
    year: Record<string, unknown> & {
      months: Array<{
        month: string
        earned: number
        irpf: number
        autonomo: number
      }>
    }
  }
  const treasury = async () =>
    (await http().get('/treasury').expect(200)).body as View
  const entryCount = () => ctx.dataSource.getRepository('taxEntries').count()

  it('without a Treasury account: nulls and zeros, and no adjustments', async () => {
    expect(await treasury()).toEqual({
      accountId: null,
      institution: null,
      balance: null,
      reserves: { vat: 0, irpf: 0 },
      available: null,
      rates: { vat: 21, withheld: 15, irpf: 30 },
      year: {
        earned: 0,
        irpfWithheld: 0,
        irpfSetAside: 0,
        irpfDeductions: 0,
        autonomo: 0,
        vatCollected: 0,
        vatPaid: 0,
        vatDeductible: 0,
        months: expect.any(Array) as unknown,
      },
    })
    expect((await treasury()).year.months).toHaveLength(currentMonth)
    await http()
      .post('/treasury/adjustments')
      .send({ tax: 'vat', amount: 10, note: null })
      .expect(409)
  })

  describe('with a Treasury account', () => {
    let account: Account
    let other: Account
    let invoice: string
    let payment: string
    let hetzner: string

    beforeEach(async () => {
      account = await ctx.seedAccount({
        role: 'treasury',
        institution: 'Revolut',
        balance: 5000,
      })
      other = await ctx.seedAccount()
      invoice = await seed(account, 3180, { name: 'Acme invoice' })
      payment = await seed(account, -630)
      hetzner = await seed(other, -42, { description: 'HETZNER' })
      const autonomo = await seed(account, -300)
      await ctx.dataSource.getRepository('transactionsCategorization').save({
        transaction: { id: autonomo },
        category: { id: await ctx.rootId('taxes') },
      })

      await patch(invoice, {
        invoice: { vat: 630, irpfWithheld: 1, irpfSetAside: 450 }, // withheld: recomputed
      }).expect(200)
      await patch(payment, { taxPayment: 'vat' }).expect(200)
      await patch(hetzner, {
        business: { includesVat: true, deductible: true },
      }).expect(200)
    })

    it('reserves, available and this year, by month', async () => {
      const view = await treasury()
      expect(view).toMatchObject({
        accountId: account.id,
        institution: 'Revolut',
        balance: 5000,
        // VAT: 630 collected − 630 paid − 7.29 deductible; IRPF: 450 set aside − 10.41
        reserves: { vat: -7.29, irpf: 439.59 },
        available: 4567.7,
      })
      expect(view.year).toMatchObject({
        earned: 3000,
        irpfWithheld: 450,
        irpfSetAside: 450,
        irpfDeductions: 10.41,
        autonomo: 300,
        vatCollected: 630,
        vatPaid: 630,
        vatDeductible: 7.29,
      })
      expect(view.year.months.at(-1)).toEqual({
        month: today.slice(0, 7),
        earned: 3000,
        irpf: 889.59,
        autonomo: 300,
      })
    })

    it('Activity shows each transaction its tax details', async () => {
      const tax = async (id: string) =>
        (
          (await http().get(`/activity/${id}`).expect(200)).body as {
            tax: unknown
          }
        ).tax
      expect(await tax(invoice)).toEqual({
        invoice: { vat: 630, irpfWithheld: 450, irpfSetAside: 450 },
        taxPayment: null,
        business: null,
      })
      expect(await tax(payment)).toEqual({
        invoice: null,
        taxPayment: 'vat',
        business: null,
      })
      expect(await tax(hetzner)).toEqual({
        invoice: null,
        taxPayment: null,
        business: { includesVat: true, deductible: true },
      })
      expect(await tax(await seed(other, -5))).toBeNull()
    })

    it('PATCH replaces a transaction entries as a set; null clears', async () => {
      expect(await entryCount()).toBe(6)
      await patch(invoice, {
        invoice: { vat: 630, irpfWithheld: 450, irpfSetAside: 0 },
      }).expect(200)
      expect(await entryCount()).toBe(5) // no set-aside entry, no duplicates
      await patch(hetzner, {
        business: { includesVat: false, deductible: true },
      }).expect(200)
      expect(await entryCount()).toBe(4)
      await patch(hetzner, { name: 'Hetzner' }).expect(200) // other fields: entries stay
      expect(await entryCount()).toBe(4)
      await patch(hetzner, { business: null }).expect(200)
      await patch(invoice, { invoice: null }).expect(200)
      expect(await entryCount()).toBe(1) // the VAT payment
    })

    it('PATCH rejects tax details that do not fit, and changes nothing', async () => {
      const otherIn = await seed(other, 100)
      await patch(otherIn, {
        invoice: { vat: 1, irpfWithheld: 1, irpfSetAside: 1 },
      }).expect(400) // not into Treasury
      await patch(invoice, { taxPayment: 'irpf' }).expect(400) // money in
      await patch(await seed(other, -20), { taxPayment: 'irpf' }).expect(400) // not Treasury
      await patch(invoice, {
        business: { includesVat: true, deductible: true },
      }).expect(400) // money in
      await patch(payment, {
        business: { includesVat: true, deductible: true },
      }).expect(400) // also a tax payment
      await patch(invoice, { invoice: { vat: -1, irpfSetAside: 0 } }).expect(
        400
      )
      await patch(otherIn, {
        name: 'Renamed',
        invoice: { vat: 1, irpfWithheld: 1, irpfSetAside: 1 },
      }).expect(400)
      expect(
        (await ctx.transactions.findOneBy({ id: otherIn }))!.name
      ).toBeNull()
      expect(await entryCount()).toBe(6)
    })

    it('adjustments move a reserve and answer the treasury', async () => {
      const before = await treasury()
      const after = (
        await http()
          .post('/treasury/adjustments')
          .send({ tax: 'irpf', amount: 50, note: '  Correction ' })
          .expect(200)
      ).body as View
      expect(after.reserves.irpf).toBeCloseTo(before.reserves.irpf + 50, 2)
      expect(after.available).toBeCloseTo(before.available! - 50, 2)
      expect(after.year).toEqual(before.year) // not income or taxes

      for (const body of [
        { tax: 'iva', amount: 5, note: null },
        { tax: 'vat', amount: 0, note: null },
        { tax: 'vat', amount: 0.001, note: null },
        { tax: 'vat', amount: '5', note: null },
        { tax: 'vat', amount: 5, note: 3 },
      ]) {
        await http().post('/treasury/adjustments').send(body).expect(400)
      }
    })

    it('lists entries newest first, a page at a time, with labels', async () => {
      await http()
        .post('/treasury/adjustments')
        .send({ tax: 'vat', amount: -5, note: null })
        .expect(200)
      type Page = {
        items: Array<{ id: string; type: string; label: string; date: string }>
        hasMore: boolean
      }
      const pages: Page[] = []
      let before = ''
      do {
        const page = (
          await http()
            .get(`/treasury/entries?limit=2${before && `&before=${before}`}`)
            .expect(200)
        ).body as Page
        pages.push(page)
        before = page.items.at(-1)?.id ?? ''
      } while (pages.at(-1)!.hasMore)

      const items = pages.flatMap((page) => page.items)
      expect(pages.map((page) => page.items.length)).toEqual([2, 2, 2, 1])
      expect(new Set(items.map((item) => item.id)).size).toBe(7)
      // The adjustment is the newest (same day, created last).
      expect(items[0]).toMatchObject({
        type: 'adjustment',
        label: 'Adjustment',
        transactionId: null,
        amount: -5,
        date: today,
      })
      const labels = new Set(items.map((item) => item.label))
      expect(labels).toEqual(
        new Set(['Adjustment', 'Acme invoice', 'BANK -630', 'HETZNER'])
      )

      await http().get('/treasury/entries?limit=0').expect(400)
      await http().get('/treasury/entries?limit=abc').expect(400)
      await http().get('/treasury/entries?before=nope').expect(400)
      await http().get(`/treasury/entries?before=${UNKNOWN}`).expect(400)
    })
  })
})
