import { TestContext } from 'src/test/test-context'
import { CatchUpService } from './catch-up.service'
import { AnalyticsService } from 'src/analytics/application/analytics.service'
import { TypeOrmAnalyticsReadModel } from 'src/analytics/infrastructure/typeorm-analytics-read-model'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { catchUpServiceFor } from 'src/test/catch-up-service'

describe('CatchUpService (Postgres)', () => {
  let ctx: TestContext
  let service: CatchUpService

  beforeAll(async () => {
    ctx = await TestContext.create()
    service = catchUpServiceFor(ctx)
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(() => ctx.clean())

  const categorize = (transactionId: string, categoryId: string) =>
    ctx.dataSource.getRepository('transactionsCategorization').save({
      transaction: { id: transactionId },
      category: { id: categoryId },
    })

  it('counts uncategorized units: ungrouped rows and whole groups', async () => {
    const checking = await ctx.seedAccount()
    const savings = await ctx.seedAccount()
    const food = await ctx.rootId('food_dining')
    const seed = (accountId = checking.id!, extra = {}) =>
      ctx.seedTransaction(accountId, extra)

    expect(await service.count()).toEqual({ count: 0 })

    const first = await seed() // 1: uncategorized
    const old = await seed(savings.id, { date: new Date('2019-01-01') }) // 2: any account, any date
    const categorized = await seed()
    await categorize(categorized.id!, food)

    // 3: an uncategorized group counts once, even across accounts and even
    // if its members have their own categories.
    const a = await seed()
    const b = await seed(savings.id)
    await categorize(a.id!, food)
    const open = await ctx.groups.save({ categoryId: null })
    await ctx.transactions.setGroup([a.id!, b.id!], open.id!)

    // A categorized group is done, even with uncategorized members.
    const c = await seed()
    const d = await seed()
    const done = await ctx.groups.save({ categoryId: food })
    await ctx.transactions.setGroup([c.id!, d.id!], done.id!)

    // Missing and deleted rows are not items; neither is a group whose
    // members are all missing.
    await seed(checking.id, { missingSince: new Date() })
    const deleted = await seed()
    await ctx.dataSource.query(
      `UPDATE transactions SET "deletedAt" = now() WHERE id = $1`,
      [deleted.id]
    )
    const gone = await seed(checking.id, { missingSince: new Date() })
    const ghost = await ctx.groups.save({ categoryId: null })
    await ctx.transactions.setGroup([gone.id!], ghost.id!)

    expect(await service.count()).toEqual({ count: 3 })

    // The queue lists exactly the counted items.
    const { items } = await service.list()
    expect(items.map((item) => item.id).sort()).toEqual(
      [first.id, old.id, open.id].sort()
    )

    // Same as analytics' unreviewed count (everything here is EUR and
    // categorized with known categories).
    const analytics = new AnalyticsService(
      new TypeOrmAnalyticsReadModel(ctx.dataSource),
      new TypeORMCategoriesRepository(ctx.dataSource)
    )
    expect((await analytics.summary({})).unreviewed.count).toBe(3)
  })
})
