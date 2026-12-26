import { BadRequestException } from '@nestjs/common'
import { TestContext } from 'src/test/test-context'
import { AnalyticsService } from './analytics.service'
import { TypeOrmAnalyticsReadModel } from '../infrastructure/typeorm-analytics-read-model'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'

/** The rules are covered by units.spec.ts; this checks the SQL feeding them. */
describe('AnalyticsService (Postgres)', () => {
  let ctx: TestContext
  let service: AnalyticsService

  beforeAll(async () => {
    ctx = await TestContext.create()
    service = new AnalyticsService(
      new TypeOrmAnalyticsReadModel(ctx.dataSource),
      new TypeORMCategoriesRepository(ctx.dataSource)
    )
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

  it('applies the rules to stored rows, groups and categories', async () => {
    const account = await ctx.seedAccount()
    const seed = (amount: number, date: string, extra = {}) =>
      ctx.seedTransaction(account.id!, {
        amount,
        date: new Date(`${date}T00:00:00Z`),
        ...extra,
      })
    const restaurants = await ctx.seedCategory({ name: 'Restaurants' })
    const salary = await ctx.seedCategory({
      name: 'Salary',
      parentId: await ctx.rootId('income'),
    })

    // Dinner on Nov 30, Bizum on Dec 2: the group counts in November.
    const dinner = await seed(-100, '2026-11-30')
    const bizum = await seed(40, '2026-12-02')
    const group = await ctx.groups.save({ categoryId: restaurants.id })
    await ctx.transactions.setGroup([dinner.id!, bizum.id!], group.id!)

    const pay = await seed(2000, '2026-11-28')
    await categorize(pay.id!, salary.id!)
    const coffee = await seed(-3, '2026-11-15')
    await categorize(coffee.id!, restaurants.id!)
    // Categorized as Restaurants but in the group: the group's category wins.
    await categorize(bizum.id!, salary.id!)
    await seed(-9.99, '2026-11-20') // uncategorized
    await seed(-50, '2026-11-21', { missingSince: new Date() }) // hidden
    await seed(-70, '2026-10-31') // outside the range

    const november = await service.summary({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    })
    expect(november).toMatchObject({
      income: 2000,
      spending: 63,
      net: 1937,
      unreviewed: { count: 1, total: -9.99 },
    })
    const food = await ctx.rootId('food_dining')
    expect(
      november.byCategory.find((c) => c.categoryId === food)!.total.spending
    ).toBe(63)

    const december = await service.summary({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    })
    expect(december).toMatchObject({ income: 0, spending: 0 })

    const onlyFood = await service.summary({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      categoryId: food,
    })
    expect(onlyFood).toMatchObject({ income: 0, spending: 63 })

    expect(
      await service.timeseries({
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        interval: 'month',
      })
    ).toEqual([
      {
        date: '2026-11-01',
        income: 2000,
        spending: 63,
        net: 1937,
        unreviewedCount: 1,
      },
    ])
  })

  it('validates dates and intervals', async () => {
    await expect(service.summary({ startDate: 'nope' })).rejects.toThrow(
      BadRequestException
    )
    await expect(service.timeseries({ interval: 'quarter' })).rejects.toThrow(
      BadRequestException
    )
    // Older clients send full timestamps: only the day is used.
    await expect(
      service.summary({ startDate: '2026-11-01T00:00:00.000Z' })
    ).resolves.toMatchObject({ spending: 0 })
  })

  it('buckets by year, a group on its main transaction year', async () => {
    const account = await ctx.seedAccount()
    const food = await ctx.rootId('food_dining')
    const seed = (amount: number, date: string) =>
      ctx.seedTransaction(account.id!, {
        amount,
        date: new Date(`${date}T00:00:00Z`),
      })

    // Dinner on Dec 30, the Bizum paying part of it back in January.
    const dinner = await seed(-100, '2025-12-30')
    const bizum = await seed(40, '2026-01-02')
    const group = await ctx.groups.save({ categoryId: food })
    await ctx.transactions.setGroup([dinner.id!, bizum.id!], group.id!)
    const coffee = await seed(-3, '2026-02-01')
    await categorize(coffee.id!, food)

    expect(await service.timeseries({ interval: 'year' })).toEqual([
      {
        date: '2025-01-01',
        income: 0,
        spending: 60,
        net: -60,
        unreviewedCount: 0,
      },
      {
        date: '2026-01-01',
        income: 0,
        spending: 3,
        net: -3,
        unreviewedCount: 0,
      },
    ])
  })
})
