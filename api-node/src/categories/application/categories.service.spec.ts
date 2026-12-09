import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { TestContext } from 'src/test/test-context'
import { TypeORMCategoriesRepository } from '../infrastructure/typeorm-categories.repository'
import { CategoriesService } from './categories.service'
import { ROOT_CATEGORIES } from '../domain/root-categories'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'

describe('CategoriesService (Postgres)', () => {
  let ctx: TestContext
  let service: CategoriesService
  let food: string
  let income: string

  beforeAll(async () => {
    ctx = await TestContext.create()
    service = new CategoriesService(
      new TypeORMCategoriesRepository(ctx.dataSource)
    )
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    food = await ctx.rootId('food_dining')
    income = await ctx.rootId('income')
  })

  it('the migration seeds exactly the static roots, with their kinds', async () => {
    const roots = (await service.findAll()).filter((c) => c.isSystem)
    expect(
      roots.map(({ systemKey, name, kind, parentId }) => ({
        systemKey,
        name,
        kind,
        parentId,
      }))
    ).toEqual(ROOT_CATEGORIES.map((root) => ({ ...root, parentId: null })))
  })

  it('children inherit their root kind at any depth', async () => {
    const restaurants = await service.create({
      name: ' Restaurants ',
      parentId: food,
    })
    const pizza = await service.create({
      name: 'Pizza',
      parentId: restaurants.id,
    })
    expect(restaurants).toMatchObject({
      name: 'Restaurants',
      kind: 'expense',
      isSystem: false,
    })
    expect(pizza.kind).toBe('expense')

    await service.update(restaurants.id, { parentId: income })
    expect((await service.findOne(pizza.id)).kind).toBe('income')
  })

  it('refuses new roots and missing parents', async () => {
    await expect(service.create({ name: 'Root' })).rejects.toThrow(
      BadRequestException
    )
    await expect(
      service.create({
        name: 'X',
        parentId: '00000000-0000-0000-0000-000000000000',
      })
    ).rejects.toThrow(EntityNotFoundException)
    await expect(
      service.create({ name: '  ', parentId: food })
    ).rejects.toThrow(BadRequestException)
  })

  it('roots cannot be renamed, moved or deleted', async () => {
    const child = await service.create({ name: 'Child', parentId: income })
    await expect(service.update(food, { name: 'Food' })).rejects.toThrow(
      ForbiddenException
    )
    await expect(service.update(food, { parentId: child.id })).rejects.toThrow(
      ForbiddenException
    )
    await expect(service.remove(food)).rejects.toThrow(ForbiddenException)
  })

  it('a child cannot become a root or move under its own subtree', async () => {
    const a = await service.create({ name: 'A', parentId: food })
    const b = await service.create({ name: 'B', parentId: a.id })
    await expect(service.update(a.id, { parentId: null })).rejects.toThrow(
      BadRequestException
    )
    await expect(service.update(a.id, { parentId: b.id })).rejects.toThrow(
      BadRequestException
    )
    await expect(service.update(a.id, { parentId: a.id })).rejects.toThrow(
      BadRequestException
    )
    expect((await service.update(a.id, { name: 'A2' })).name).toBe('A2')
  })

  it('deleting a category moves its children and transactions to its parent', async () => {
    const restaurants = await service.create({
      name: 'Restaurants',
      parentId: food,
    })
    const pizza = await service.create({
      name: 'Pizza',
      parentId: restaurants.id,
    })
    const account = await ctx.seedAccount()
    const tx = await ctx.seedTransaction(account.id!)
    await ctx.dataSource.getRepository('transactionsCategorization').save({
      transaction: { id: tx.id },
      category: { id: restaurants.id },
    })

    await service.remove(restaurants.id)

    expect((await service.findOne(pizza.id)).parentId).toBe(food)
    const [row] = await ctx.dataSource.query<Array<{ categoryId: string }>>(
      `SELECT "categoryId" FROM "transactionsCategorization"`
    )
    expect(row.categoryId).toBe(food)
    await expect(service.findOne(restaurants.id)).rejects.toThrow(
      EntityNotFoundException
    )
  })

  it('the database itself rejects a second root or a root without a kind', async () => {
    await expect(
      ctx.dataSource.query(
        `INSERT INTO categories (name, "parentId") VALUES ('Sneaky root', NULL)`
      )
    ).rejects.toThrow(/CHK_categories_root_shape/)
    await expect(
      ctx.dataSource.query(
        `INSERT INTO categories (name, "parentId", kind) VALUES ('Kinded child', $1, 'income')`,
        [food]
      )
    ).rejects.toThrow(/CHK_categories_root_shape/)
  })
})
