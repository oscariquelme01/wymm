import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { TestContext } from 'src/test/test-context'
import { catchUpServiceFor } from 'src/test/catch-up-service'
import { CatchUpController } from './catch-up.controller'
import { CatchUpService } from '../application/catch-up.service'
import { Account } from 'src/accounts/domain/account.entity'

/** The catch-up queue over HTTP, against Postgres. */
describe('CatchUpController (Postgres)', () => {
  let ctx: TestContext
  let app: INestApplication<App>
  let account: Account
  let food: string
  const http = () => request(app.getHttpServer())
  const UNKNOWN = '00000000-0000-0000-0000-000000000000'

  beforeAll(async () => {
    ctx = await TestContext.create()
    const moduleRef = await Test.createTestingModule({
      controllers: [CatchUpController],
      providers: [
        { provide: CatchUpService, useValue: catchUpServiceFor(ctx) },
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
    account = await ctx.seedAccount({ institution: 'Santander', role: 'needs' })
    food = await ctx.rootId('food_dining')
  })

  const seed = async (
    amount: number,
    day: string,
    extra: Record<string, unknown> = {}
  ) =>
    (
      await ctx.seedTransaction(account.id!, {
        amount,
        date: new Date(`2026-11-${day}T12:00:00Z`),
        description: `BANK ${day} ${amount}`,
        ...extra,
      })
    ).id!
  const categorize = (transactionId: string, categoryId = food) =>
    ctx.dataSource.getRepository('transactionsCategorization').save({
      transaction: { id: transactionId },
      category: { id: categoryId },
    })
  const group = async (
    ids: string[],
    fields: Record<string, unknown> = {}
  ): Promise<string> => {
    const saved = await ctx.groups.save({ categoryId: null, ...fields })
    await ctx.transactions.setGroup(ids, saved.id!)
    return saved.id!
  }
  const suggest = (
    transactionId: string,
    fields: Record<string, unknown> = {}
  ) =>
    ctx.dataSource.getRepository('transactionSuggestions').save({
      transactionId,
      name: 'Pizza Real',
      categoryId: food,
      confidence: 'high',
      reasoning: 'A pizzeria.',
      ...fields,
    })
  const suggestionCount = () =>
    ctx.dataSource.getRepository('transactionSuggestions').count()
  const nameOf = async (id: string) =>
    (await ctx.transactions.findOneBy({ id }))!.name
  const categoryOf = async (id: string) =>
    (
      await ctx.dataSource
        .getRepository<{
          transaction: { id: string }
          category: { id: string }
        }>('transactionsCategorization')
        .findOne({ where: { transaction: { id } }, relations: ['category'] })
    )?.category.id ?? null
  const items = async () =>
    (
      (await http().get('/catch-up').expect(200)).body as {
        items: Array<{ id: string }>
      }
    ).items.map((item) => item.id)
  const resolve = (id: string, body: object) =>
    http().post(`/catch-up/${id}/resolve`).send(body)
  const undo = (id: string) => http().post(`/catch-up/${id}/undo`)

  describe('GET /catch-up', () => {
    it('lists transactions and groups oldest first, with suggestions', async () => {
      const pizza = await seed(-12.5, '05', {
        description: 'PAGO EN PIZZA REAL',
      })
      await suggest(pizza)
      const dinner = await seed(-126, '07', { description: 'RESTAURANTE' })
      const bizum = await seed(15, '08', {
        description: 'BIZUM DE ANA',
        name: 'Ana',
      })
      const dinnerGroup = await group([dinner, bizum], { name: 'Dinner' })
      const later = await seed(20, '09')
      await categorize(await seed(-1, '01')) // reviewed: not listed

      const body: unknown = (await http().get('/catch-up').expect(200)).body
      const accountView = {
        id: account.id,
        institution: 'Santander',
        role: 'needs',
      }
      expect(body).toEqual({
        items: [
          {
            id: pizza,
            kind: 'transaction',
            date: '2026-11-05',
            amount: -12.5,
            description: 'PAGO EN PIZZA REAL',
            name: null,
            account: accountView,
            members: [],
            proposal: {
              name: 'Pizza Real',
              categoryId: food,
              confidence: 'high',
              reasoning: 'A pizzeria.',
            },
          },
          {
            id: dinnerGroup,
            kind: 'group',
            date: '2026-11-07',
            amount: -111,
            description: 'RESTAURANTE',
            name: 'Dinner',
            account: accountView,
            members: [
              {
                id: dinner,
                date: '2026-11-07',
                amount: -126,
                description: 'RESTAURANTE',
                name: null,
              },
              {
                id: bizum,
                date: '2026-11-08',
                amount: 15,
                description: 'BIZUM DE ANA',
                name: 'Ana',
              },
            ],
            proposal: null,
          },
          {
            id: later,
            kind: 'transaction',
            date: '2026-11-09',
            amount: 20,
            description: 'BANK 09 20',
            name: null,
            account: accountView,
            members: [],
            proposal: null,
          },
        ],
      })
      expect((await http().get('/catch-up/count').expect(200)).body).toEqual({
        count: 3,
      })
    })
  })

  describe('resolve and undo', () => {
    it('a transaction with a category, then undo', async () => {
      const pizza = await seed(-12.5, '05')
      const other = await seed(-3, '06')
      await suggest(pizza)

      expect(
        (
          await resolve(pizza, {
            name: '  Pizza ',
            categoryId: food,
            paybackOf: null,
          }).expect(200)
        ).body
      ).toEqual({ left: 1 })
      expect(await categoryOf(pizza)).toBe(food)
      expect(await nameOf(pizza)).toBe('Pizza')
      expect(await suggestionCount()).toBe(0)
      expect(await items()).toEqual([other])

      expect((await undo(pizza).expect(200)).body).toEqual({ left: 2 })
      expect(await categoryOf(pizza)).toBeNull()
      expect(await nameOf(pizza)).toBeNull()
      expect(await items()).toEqual([pizza, other])

      await undo(pizza).expect(404) // already unreviewed
    })

    it('a group with a category, then undo', async () => {
      const groupId = await group([
        await seed(-126, '07'),
        await seed(15, '08'),
      ])

      expect(
        (
          await resolve(groupId, {
            name: 'Cena',
            categoryId: food,
            paybackOf: null,
          }).expect(200)
        ).body
      ).toEqual({ left: 0 })
      expect(await ctx.groups.findOneBy({ id: groupId })).toMatchObject({
        name: 'Cena',
        categoryId: food,
      })

      expect((await undo(groupId).expect(200)).body).toEqual({ left: 1 })
      expect(await ctx.groups.findOneBy({ id: groupId })).toMatchObject({
        name: null,
        categoryId: null,
      })
      await undo(groupId).expect(404)
    })

    it('a payback of an ungrouped expense creates a group in its category; undo dissolves it', async () => {
      const expense = await seed(-40, '03')
      await categorize(expense)
      const bizum = await seed(20, '05')
      await suggest(bizum, { categoryId: null })

      expect(
        (
          await resolve(bizum, {
            name: 'Bizum from Ana',
            categoryId: null,
            paybackOf: expense,
          }).expect(200)
        ).body
      ).toEqual({ left: 0 })
      const created = await ctx.groups.findOneBy({
        anchorTransactionId: expense,
      })
      expect(created).toMatchObject({ source: 'user', categoryId: food })
      const members = await ctx.transactions.findBy({ groupId: created!.id })
      expect(members.map((m) => m.id).sort()).toEqual([expense, bizum].sort())
      expect(await nameOf(bizum)).toBe('Bizum from Ana')
      expect(await suggestionCount()).toBe(0)

      expect((await undo(bizum).expect(200)).body).toEqual({ left: 1 })
      expect(await ctx.groups.count()).toBe(0)
      expect(await nameOf(bizum)).toBeNull()
      expect(await categoryOf(expense)).toBe(food) // the expense is untouched
      expect(await items()).toEqual([bizum])
      await undo(bizum).expect(404)
    })

    it('a payback of an unreviewed expense creates an unreviewed group', async () => {
      const expense = await seed(-40, '03')
      const bizum = await seed(20, '05')
      expect(
        (await resolve(bizum, { name: null, paybackOf: expense }).expect(200))
          .body
      ).toEqual({ left: 1 })
      const [item] = (
        (await http().get('/catch-up').expect(200)).body as {
          items: Array<{ kind: string; amount: number }>
        }
      ).items
      expect(item).toMatchObject({ kind: 'group', amount: -20 })
    })

    it('a payback of a grouped expense joins its group; undo leaves it', async () => {
      const dinner = await seed(-126, '07')
      const first = await seed(15, '08')
      const groupId = await group([dinner, first], { categoryId: food })
      const second = await seed(13.5, '09')

      await resolve(second, { name: null, paybackOf: dinner }).expect(200)
      expect(
        (await ctx.transactions.findBy({ groupId })).map((m) => m.id).sort()
      ).toEqual([dinner, first, second].sort())

      await undo(second).expect(200)
      expect(
        (await ctx.transactions.findBy({ groupId })).map((m) => m.id).sort()
      ).toEqual([dinner, first].sort()) // still 2 members: not dissolved
      expect(await items()).toEqual([second])
    })

    it('rejects bad requests', async () => {
      const out = await seed(-10, '01')
      const bizum = await seed(20, '02')
      const otherIn = await seed(30, '03')
      const transferOut = await seed(-50, '04')
      await group([transferOut, await seed(50, '04')], {
        source: 'transfer',
        categoryId: await ctx.rootId('transfers'),
      })
      const groupId = await group([await seed(-5, '05'), await seed(5, '05')])

      await resolve(UNKNOWN, { categoryId: food }).expect(404)
      await resolve('nope', { categoryId: food }).expect(400)
      await resolve(bizum, { categoryId: food, paybackOf: out }).expect(400)
      await resolve(bizum, { name: 'x' }).expect(400)
      await resolve(bizum, { categoryId: UNKNOWN }).expect(404)
      await resolve(bizum, { categoryId: 'not-a-uuid' }).expect(404)
      await resolve(out, { paybackOf: transferOut }).expect(400) // money out
      await resolve(groupId, { paybackOf: out }).expect(400) // a group
      await resolve(bizum, { paybackOf: otherIn }).expect(400) // not an expense
      await resolve(bizum, { paybackOf: transferOut }).expect(400) // a transfer
      await resolve(bizum, { paybackOf: 'nope' }).expect(400)
      await undo(UNKNOWN).expect(404)
      await undo(out).expect(404)

      // Nothing changed.
      expect(await http().get('/catch-up/count').expect(200)).toMatchObject({
        body: { count: 4 },
      })
    })
  })

  describe('tax details', () => {
    type Entry = { type: string; amount: number; transactionId: string }
    const entries = () =>
      ctx.dataSource
        .getRepository<Entry>('taxEntries')
        .find()
        .then((rows) =>
          rows
            .map(({ type, amount, transactionId }) => ({
              type,
              amount,
              transactionId,
            }))
            .sort((a, b) => a.type.localeCompare(b.type))
        )
    const onTreasury = async (amount: number) => {
      const treasury = await ctx.seedAccount({ role: 'treasury' })
      return (
        await ctx.seedTransaction(treasury.id!, {
          amount,
          date: new Date('2026-11-05T12:00:00Z'),
        })
      ).id!
    }

    it('an invoice, with a category; undo removes its entries', async () => {
      const invoice = await onTreasury(3180)
      const work = await ctx.rootId('income')
      await resolve(invoice, {
        name: 'Acme',
        categoryId: work,
        invoice: { vat: 630, irpfWithheld: 450, irpfSetAside: 450 },
      }).expect(200)
      expect(await entries()).toEqual([
        { type: 'irpf_set_aside', amount: 450, transactionId: invoice },
        { type: 'irpf_withheld', amount: 450, transactionId: invoice },
        { type: 'vat_collected', amount: 630, transactionId: invoice },
      ])
      await undo(invoice).expect(200)
      expect(await entries()).toEqual([])
    })

    it('a tax payment and a business expense', async () => {
      const payment = await onTreasury(-630)
      await resolve(payment, {
        categoryId: await ctx.rootId('taxes'),
        taxPayment: 'vat',
      }).expect(200)
      const hetzner = await seed(-42, '06')
      await resolve(hetzner, {
        categoryId: food,
        business: { includesVat: true, deductible: true },
      }).expect(200)
      expect(await entries()).toEqual([
        { type: 'irpf_deduction', amount: -10.41, transactionId: hetzner },
        { type: 'vat_deductible', amount: -7.29, transactionId: hetzner },
        { type: 'vat_paid', amount: -630, transactionId: payment },
      ])
      await undo(hetzner).expect(200)
      expect((await entries()).map((e) => e.transactionId)).toEqual([payment])
    })

    it('a payback leaves no entries behind on undo', async () => {
      const expense = await seed(-40, '03')
      const bizum = await seed(20, '05')
      await categorize(expense)
      // Money in outside Treasury can't be an invoice: 400, nothing written.
      await resolve(bizum, {
        paybackOf: expense,
        invoice: { vat: 1, irpfWithheld: 1, irpfSetAside: 1 },
      }).expect(400)
      expect(await ctx.groups.count()).toBe(0)
      await resolve(bizum, { paybackOf: expense }).expect(200)
      await undo(bizum).expect(200)
      expect(await entries()).toEqual([])
    })

    it('rejects tax details that do not fit', async () => {
      const out = await seed(-10, '01')
      const groupId = await group([await seed(-5, '02'), await seed(5, '02')])
      await resolve(out, { categoryId: food, taxPayment: 'vat' }).expect(400) // not Treasury
      await resolve(out, { categoryId: food, taxPayment: 'iva' }).expect(400)
      await resolve(groupId, {
        categoryId: food,
        business: { includesVat: true, deductible: false },
      }).expect(400) // a group
      expect(await entries()).toEqual([])
      expect(await categoryOf(out)).toBeNull() // rolled back
    })
  })

  describe('GET /catch-up/:id/payback-candidates', () => {
    it('lists outflows newest first, with group totals, filtered by q', async () => {
      const bizum = await seed(15, '20')
      const cafe = await seed(-10, '01', { description: 'CAFÉ CENTRAL' })
      const books = await seed(-50, '03', {
        description: 'AMAZON MKTPLACE',
        name: 'Libros',
      })
      const dinner = await seed(-126, '05', { description: 'RESTAURANTE' })
      const dinnerGroup = await group([dinner, await seed(15, '06')])
      const transferOut = await seed(-100, '07')
      await group([transferOut, await seed(100, '07')], { source: 'transfer' })
      await seed(-1, '08', { missingSince: new Date() })
      await seed(40, '09') // money in

      const candidates = (q = '') =>
        http().get(`/catch-up/${bizum}/payback-candidates${q}`)

      expect((await candidates().expect(200)).body).toEqual([
        {
          transactionId: dinner,
          groupId: dinnerGroup,
          name: 'RESTAURANTE',
          date: '2026-11-05',
          amount: -111,
          paybacks: 1,
        },
        {
          transactionId: books,
          groupId: null,
          name: 'Libros',
          date: '2026-11-03',
          amount: -50,
          paybacks: 0,
        },
        {
          transactionId: cafe,
          groupId: null,
          name: 'CAFÉ CENTRAL',
          date: '2026-11-01',
          amount: -10,
          paybacks: 0,
        },
      ])

      const ids = async (q: string) =>
        (
          (await candidates(q).expect(200)).body as Array<{
            transactionId: string
          }>
        ).map((c) => c.transactionId)
      expect(await ids('?q=cafe')).toEqual([cafe]) // accents and case
      expect(await ids('?q=LIBROS')).toEqual([books]) // the name
      expect(await ids('?q=amazon')).toEqual([books]) // the description
      expect(await ids('?q=%25')).toEqual([]) // LIKE wildcards are literal
      expect(await ids('?limit=1')).toEqual([dinner])
      expect(await ids('?limit=100')).toHaveLength(3) // capped at 20
    })

    it('only for money-in transactions in the queue', async () => {
      const out = await seed(-10, '01')
      const groupId = await group([await seed(-5, '02'), await seed(5, '02')])
      const bizum = await seed(15, '03')
      await categorize(bizum)

      await http().get(`/catch-up/${out}/payback-candidates`).expect(400)
      await http().get(`/catch-up/${groupId}/payback-candidates`).expect(400)
      await http().get(`/catch-up/${bizum}/payback-candidates`).expect(404)
      await http().get(`/catch-up/${UNKNOWN}/payback-candidates`).expect(404)
      await http().get('/catch-up/nope/payback-candidates').expect(400)
      const item = await seed(20, '04')
      await http()
        .get(`/catch-up/${item}/payback-candidates?limit=0`)
        .expect(400)
      await http()
        .get(`/catch-up/${item}/payback-candidates?limit=abc`)
        .expect(400)
    })
  })
})
