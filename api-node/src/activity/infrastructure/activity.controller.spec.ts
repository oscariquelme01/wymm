import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { TestContext } from 'src/test/test-context'
import { ActivityController } from './activity.controller'
import { ActivityService } from '../application/activity.service'
import { TypeOrmActivityReadModel } from './typeorm-activity-read-model'
import { TransactionsController } from 'src/transactions/infrastructure/transactions.controller'
import { TransactionGroupsController } from 'src/transactions/infrastructure/transaction-groups.controller'
import { UpdateTransactionUseCase } from 'src/transactions/application/update-transaction.use-case'
import { TransactionGroupsService } from 'src/transactions/application/transaction-groups.service'
import { TypeORMTransactionCategorizationRepository } from 'src/transactions/infrastructure/typeorm-transactions-categorization.repository'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { TypeOrmUnitOfWork } from 'src/db/infrastructure/typeorm-unit-of-work'
import { Account } from 'src/accounts/domain/account.entity'
import { ActivityItem } from '../domain/activity-item'

/**
 * GET /activity over HTTP against Postgres, plus the edits the Activity
 * screen makes through /transactions and /groups.
 */
describe('ActivityController (Postgres)', () => {
  let ctx: TestContext
  let app: INestApplication<App>
  let santander: Account
  let bbva: Account
  let food: string
  let transfers: string
  const http = () => request(app.getHttpServer())
  const UNKNOWN = '00000000-0000-0000-0000-000000000000'

  beforeAll(async () => {
    ctx = await TestContext.create()
    const categories = new TypeORMCategoriesRepository(ctx.dataSource)
    const moduleRef = await Test.createTestingModule({
      controllers: [
        ActivityController,
        TransactionsController,
        TransactionGroupsController,
      ],
      providers: [
        {
          provide: ActivityService,
          useValue: new ActivityService(
            new TypeOrmActivityReadModel(ctx.dataSource)
          ),
        },
        {
          provide: UpdateTransactionUseCase,
          useValue: new UpdateTransactionUseCase(
            ctx.transactions,
            new TypeORMTransactionCategorizationRepository(ctx.dataSource),
            categories
          ),
        },
        {
          provide: TransactionGroupsService,
          useValue: new TransactionGroupsService(
            ctx.groups,
            ctx.transactions,
            categories,
            new TypeOrmUnitOfWork(ctx.dataSource)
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

  const seed = async (
    account: Account,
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
  const categorize = (transactionId: string, categoryId: string) =>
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
  const list = async (query = '') =>
    (
      (await http().get(`/activity${query}`).expect(200)).body as {
        items: ActivityItem[]
      }
    ).items
  const ids = async (query = '') => (await list(query)).map((item) => item.id)
  const one = async (id: string) =>
    (await http().get(`/activity/${id}`).expect(200)).body as ActivityItem

  // The scene: a coffee, a dinner paid back by a Bizum (from another
  // account), a transfer between the two accounts and an unreviewed salary.
  let coffee: string
  let dinner: string
  let bizum: string
  let dinnerGroup: string
  let transferOut: string
  let transferGroup: string
  let salary: string
  let missing: string

  beforeEach(async () => {
    await ctx.clean()
    santander = await ctx.seedAccount({
      institution: 'Santander',
      role: 'needs',
    })
    bbva = await ctx.seedAccount({ institution: 'BBVA' })
    food = await ctx.rootId('food_dining')
    transfers = await ctx.rootId('transfers')

    coffee = await seed(santander, -3.5, '10', { name: 'Coffee' })
    await categorize(coffee, food)
    dinner = await seed(santander, -126, '07', { description: 'RESTAURANTE' })
    bizum = await seed(bbva, 15, '08', { description: 'BIZUM DE ANA' })
    dinnerGroup = await group([dinner, bizum], {
      name: 'Dinner',
      categoryId: food,
    })
    transferOut = await seed(santander, -500, '05')
    transferGroup = await group([transferOut, await seed(bbva, 500, '06')], {
      source: 'transfer',
      categoryId: transfers,
      anchorTransactionId: transferOut,
    })
    salary = await seed(bbva, 2000, '01')
    missing = await seed(santander, -9, '09', { missingSince: new Date() })
    const deleted = await seed(santander, -8, '09')
    await ctx.dataSource.query(
      `UPDATE transactions SET "deletedAt" = now() WHERE id = $1`,
      [deleted]
    )
  })

  describe('GET /activity', () => {
    it('lists items newest first, groups collapsed (transfers too)', async () => {
      const items = await list()
      expect(items.map((item) => item.id)).toEqual([
        coffee,
        dinnerGroup,
        transferGroup,
        salary,
      ])
      const santanderView = {
        id: santander.id,
        institution: 'Santander',
        role: 'needs',
      }
      const bbvaView = { id: bbva.id, institution: 'BBVA', role: null }
      expect(items[0]).toEqual({
        id: coffee,
        kind: 'transaction',
        date: '2026-11-10',
        amount: -3.5,
        description: 'BANK 10 -3.5',
        name: 'Coffee',
        categoryId: food,
        account: santanderView,
        members: [],
      })
      expect(items[1]).toEqual({
        id: dinnerGroup,
        kind: 'group',
        date: '2026-11-07',
        amount: -111,
        description: 'RESTAURANTE',
        name: 'Dinner',
        categoryId: food,
        account: santanderView,
        members: [
          {
            id: dinner,
            date: '2026-11-07',
            amount: -126,
            description: 'RESTAURANTE',
            name: null,
            account: santanderView,
          },
          {
            id: bizum,
            date: '2026-11-08',
            amount: 15,
            description: 'BIZUM DE ANA',
            name: null,
            account: bbvaView,
          },
        ],
      })
      expect(items[2]).toMatchObject({
        kind: 'group',
        date: '2026-11-05', // the outgoing leg, the chosen main transaction
        amount: 0,
        categoryId: transfers,
      })
      expect(items[3]).toMatchObject({ categoryId: null, account: bbvaView })
    })

    it('filters by the item: a group by its main date and net amount', async () => {
      // The transfer's incoming leg is on the 6th, but the group counts on the 5th.
      expect(await ids('?from=2026-11-06')).toEqual([coffee, dinnerGroup])
      // The Bizum is on the 8th; the dinner group is the 7th.
      expect(await ids('?from=2026-11-07&to=2026-11-07')).toEqual([dinnerGroup])
      expect(await ids('?to=2026-11-05')).toEqual([transferGroup, salary])
      expect(await ids('?type=in')).toEqual([salary]) // the transfer nets 0
      expect(await ids('?type=out')).toEqual([coffee, dinnerGroup])
      // The dinner itself is 126, but the group nets 111.
      expect(await ids('?minAmount=120')).toEqual([salary])
      expect(await ids('?minAmount=100&maxAmount=200')).toEqual([dinnerGroup])
      expect(await ids('?maxAmount=3.5')).toEqual([coffee, transferGroup])
      expect(await ids('?unreviewed=true')).toEqual([salary])
      expect(await ids('?unreviewed=true&type=out')).toEqual([])
    })

    it('rejects invalid filters', async () => {
      for (const query of [
        '?from=2026-13-01',
        '?to=yesterday',
        '?from=2026-11-02&to=2026-11-01',
        '?from=2026-11-01&from=2026-11-02',
        '?type=both',
        '?minAmount=-1',
        '?maxAmount=abc',
        '?minAmount=10&maxAmount=5',
        '?unreviewed=yes',
      ]) {
        const body = (await http().get(`/activity${query}`).expect(400))
          .body as { message: string }
        expect(body.message).toEqual(expect.any(String))
      }
    })
  })

  describe('GET /activity/:id', () => {
    it('finds a transaction, a grouped transaction (as its group) or a group', async () => {
      expect(await one(coffee)).toMatchObject({
        id: coffee,
        kind: 'transaction',
      })
      expect(await one(bizum)).toMatchObject({ id: dinnerGroup, kind: 'group' })
      const byGroupId = await one(dinnerGroup)
      expect(byGroupId.members.map((member) => member.id)).toEqual([
        dinner,
        bizum,
      ])
      await http().get(`/activity/${UNKNOWN}`).expect(404)
      await http().get(`/activity/${missing}`).expect(404)
      await http().get('/activity/nope').expect(400)
    })
  })

  describe('edits from the Activity screen', () => {
    it('renames a transaction and changes or clears its category', async () => {
      const shopping = await ctx.rootId('shopping')
      await http()
        .patch(`/transactions/${coffee}`)
        .send({ name: 'Flat white', categoryId: shopping })
        .expect(200)
      expect(await one(coffee)).toMatchObject({
        name: 'Flat white',
        categoryId: shopping,
      })

      await http()
        .patch(`/transactions/${coffee}`)
        .send({ categoryId: null })
        .expect(200)
      expect(await ids('?unreviewed=true')).toEqual([coffee, salary])
    })

    it("a grouped transaction's own category doesn't change its group", async () => {
      await http()
        .patch(`/transactions/${bizum}`)
        .send({ categoryId: await ctx.rootId('gifts') })
        .expect(200)
      expect(await one(dinnerGroup)).toMatchObject({ categoryId: food })
    })

    it('renames a group and changes its category', async () => {
      const entertainment = await ctx.rootId('entertainment')
      await http()
        .patch(`/groups/${dinnerGroup}`)
        .send({ name: 'Cena', categoryId: entertainment })
        .expect(200)
      expect(await one(dinnerGroup)).toMatchObject({
        name: 'Cena',
        categoryId: entertainment,
      })
      await http()
        .patch(`/groups/${dinnerGroup}`)
        .send({ categoryId: null })
        .expect(200)
      expect(await ids('?unreviewed=true')).toEqual([dinnerGroup, salary])
    })

    it('unlinks one of 3 members; refuses to leave fewer than 2', async () => {
      const second = await seed(santander, 13.5, '09')
      await http()
        .patch(`/groups/${dinnerGroup}`)
        .send({ addTransactionIds: [second] })
        .expect(200)
      expect((await one(dinnerGroup)).members).toHaveLength(3)

      await http()
        .patch(`/groups/${dinnerGroup}`)
        .send({ removeTransactionIds: [second] })
        .expect(200)
      expect((await one(dinnerGroup)).members).toHaveLength(2)
      expect(await one(second)).toMatchObject({
        id: second,
        kind: 'transaction',
      })

      await http()
        .patch(`/groups/${dinnerGroup}`)
        .send({ removeTransactionIds: [bizum] })
        .expect(400)
    })

    it('deleting a 2-member group brings its members back as items', async () => {
      await http().delete(`/groups/${dinnerGroup}`).expect(204)
      expect(await ids()).toEqual([
        coffee,
        bizum,
        dinner,
        transferGroup,
        salary,
      ])
      await http().get(`/activity/${dinnerGroup}`).expect(404)
    })
  })
})
