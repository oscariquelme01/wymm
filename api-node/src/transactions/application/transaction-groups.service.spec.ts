import { BadRequestException, ConflictException } from '@nestjs/common'
import { TestContext } from 'src/test/test-context'
import { TransactionGroupsService } from './transaction-groups.service'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { TypeOrmUnitOfWork } from 'src/db/infrastructure/typeorm-unit-of-work'
import { CategoriesService } from 'src/categories/application/categories.service'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'

describe('TransactionGroupsService (Postgres)', () => {
  let ctx: TestContext
  let service: TransactionGroupsService
  let categories: CategoriesService
  let dinner: string
  let bizums: string[]
  let other: string

  beforeAll(async () => {
    ctx = await TestContext.create()
    const categoriesRepository = new TypeORMCategoriesRepository(ctx.dataSource)
    service = new TransactionGroupsService(
      ctx.groups,
      ctx.transactions,
      categoriesRepository,
      new TypeOrmUnitOfWork(ctx.dataSource)
    )
    categories = new CategoriesService(categoriesRepository)
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    const santander = await ctx.seedAccount({ name: 'Santander' })
    const bbva = await ctx.seedAccount({ name: 'BBVA' })
    const seed = async (accountId: string, amount: number, day: string) =>
      (
        await ctx.seedTransaction(accountId, {
          amount,
          date: new Date(`2026-11-${day}T00:00:00Z`),
        })
      ).id!
    dinner = await seed(santander.id!, -126, '07')
    // A2: members can live in different accounts.
    bizums = [
      await seed(bbva.id!, 15, '08'),
      await seed(bbva.id!, 13.5, '08'),
      await seed(santander.id!, 13.33, '08'),
    ]
    other = await seed(santander.id!, -21.89, '08')
  })

  it('groups a dinner with its Bizums across accounts', async () => {
    const food = await ctx.rootId('food_dining')
    const group = await service.create({
      transactionIds: [dinner, ...bizums],
      name: ' Pizza Real ',
      categoryId: food,
    })
    expect(group).toMatchObject({
      name: 'Pizza Real',
      categoryId: food,
      source: 'user',
      total: -84.17,
      anchorTransactionId: dinner, // A1: largest amount by default
      anchorIsExplicit: false,
    })
    expect(group.transactionIds).toEqual([dinner, ...bizums].sort())

    const listed = await ctx.transactions.findAll({})
    expect(listed.find((row) => row.id === bizums[0])!.group?.name).toBe(
      'Pizza Real'
    )
    expect(listed.find((row) => row.id === other)!.group).toBeNull()
  })

  it('a transaction belongs to at most one group', async () => {
    await service.create({ transactionIds: [dinner, bizums[0]] })
    await expect(
      service.create({ transactionIds: [bizums[0], bizums[1]] })
    ).rejects.toThrow(ConflictException)
    const second = await service.create({
      transactionIds: [bizums[1], bizums[2]],
    })
    await expect(
      service.update(second.id, { addTransactionIds: [dinner] })
    ).rejects.toThrow(ConflictException)
  })

  it('validates its input', async () => {
    await expect(service.create({ transactionIds: [dinner] })).rejects.toThrow(
      BadRequestException
    )
    await expect(
      service.create({ transactionIds: [dinner, dinner] })
    ).rejects.toThrow(BadRequestException)
    await expect(
      service.create({
        transactionIds: [dinner, '00000000-0000-0000-0000-000000000000'],
      })
    ).rejects.toThrow(EntityNotFoundException)
    await expect(
      service.create({
        transactionIds: [dinner, bizums[0]],
        anchorTransactionId: other,
      })
    ).rejects.toThrow(BadRequestException)
    await expect(
      service.create({
        transactionIds: [dinner, bizums[0]],
        categoryId: '00000000-0000-0000-0000-000000000000',
      })
    ).rejects.toThrow(EntityNotFoundException)
    // Nothing was half-created.
    expect(await ctx.groups.count()).toBe(0)
  })

  it('is all-or-nothing: a failure while adding members leaves no group', async () => {
    const setGroup = jest
      .spyOn(ctx.transactions, 'setGroup')
      .mockRejectedValueOnce(new Error('write failed'))
    try {
      await expect(
        service.create({ transactionIds: [dinner, bizums[0]] })
      ).rejects.toThrow('write failed')
      expect(await ctx.groups.count()).toBe(0)
    } finally {
      setGroup.mockRestore()
    }
  })

  it('edits members, the main transaction and the category', async () => {
    const group = await service.create({
      transactionIds: [dinner, bizums[0]],
      anchorTransactionId: bizums[0],
    })
    expect(group).toMatchObject({
      anchorTransactionId: bizums[0],
      anchorIsExplicit: true,
    })

    const grown = await service.update(group.id, {
      addTransactionIds: [bizums[1], bizums[2]],
      removeTransactionIds: [bizums[0]],
      categoryId: await ctx.rootId('food_dining'),
    })
    expect(grown.transactionIds).toEqual([dinner, bizums[1], bizums[2]].sort())
    // The chosen main transaction left: back to the default.
    expect(grown).toMatchObject({
      anchorTransactionId: dinner,
      anchorIsExplicit: false,
    })

    await expect(
      service.update(group.id, { removeTransactionIds: [bizums[1], bizums[2]] })
    ).rejects.toThrow(BadRequestException)
    await expect(
      service.update(group.id, { removeTransactionIds: [other] })
    ).rejects.toThrow(BadRequestException)

    const cleared = await service.update(group.id, { categoryId: null })
    expect(cleared.categoryId).toBeNull()
  })

  it('deleting a group releases its members', async () => {
    const group = await service.create({ transactionIds: [dinner, bizums[0]] })
    await service.remove(group.id)
    expect(await ctx.groups.count()).toBe(0)
    const rows = await ctx.transactions.findByIds([dinner, bizums[0]])
    expect(rows.map((row) => row.groupId)).toEqual([null, null])
    await expect(service.findOne(group.id)).rejects.toThrow(
      EntityNotFoundException
    )
  })

  it('deleting a group category moves the group to the parent category (A8)', async () => {
    const food = await ctx.rootId('food_dining')
    const restaurants = await categories.create({
      name: 'Restaurants',
      parentId: food,
    })
    const group = await service.create({
      transactionIds: [dinner, bizums[0]],
      categoryId: restaurants.id,
    })
    await categories.remove(restaurants.id)
    expect((await service.findOne(group.id)).categoryId).toBe(food)
  })

  it('missing members are left out of the total', async () => {
    const group = await service.create({
      transactionIds: [dinner, ...bizums],
    })
    await ctx.transactions.update(
      { id: bizums[0] },
      { missingSince: new Date() }
    )
    expect((await service.findOne(group.id)).total).toBe(-99.17)
  })
})
