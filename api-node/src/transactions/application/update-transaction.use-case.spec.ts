import { BadRequestException } from '@nestjs/common'
import { TestContext } from 'src/test/test-context'
import { UpdateTransactionUseCase } from './update-transaction.use-case'
import { TypeORMTransactionCategorizationRepository } from '../infrastructure/typeorm-transactions-categorization.repository'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'

describe('UpdateTransactionUseCase (Postgres)', () => {
  let ctx: TestContext
  let useCase: UpdateTransactionUseCase
  let transactionId: string

  beforeAll(async () => {
    ctx = await TestContext.create()
    useCase = new UpdateTransactionUseCase(
      ctx.transactions,
      new TypeORMTransactionCategorizationRepository(ctx.dataSource),
      new TypeORMCategoriesRepository(ctx.dataSource)
    )
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    const account = await ctx.seedAccount()
    transactionId = (
      await ctx.seedTransaction(account.id!, {
        amount: -42.5,
        description: 'PAGO MOVIL EN PIZZA REAL',
      })
    ).id!
  })

  it('bank data is read-only', async () => {
    for (const field of [
      'amount',
      'date',
      'currency',
      'accountId',
      'type',
      'description',
    ]) {
      await expect(
        useCase.execute(transactionId, { [field]: 1 } as never)
      ).rejects.toThrow(BadRequestException)
    }
    const row = await ctx.transactions.findOneBy({ id: transactionId })
    expect(row!.amount).toBe(-42.5)
  })

  it('renames and categorizes, then uncategorizes with null', async () => {
    const pizza = await ctx.seedCategory({ name: 'Pizza' })

    const updated = await useCase.execute(transactionId, {
      name: '  Pizza with friends ',
      categoryId: pizza.id,
    })
    expect(updated.name).toBe('Pizza with friends')
    expect(updated.description).toBe('PAGO MOVIL EN PIZZA REAL') // the bank's text stays
    expect(updated.transactionCategorization.category.name).toBe('Pizza')

    const food = await ctx.rootId('food_dining')
    const moved = await useCase.execute(transactionId, { categoryId: food })
    expect(moved.transactionCategorization.category.id).toBe(food)

    const cleared = await useCase.execute(transactionId, { categoryId: null })
    expect(cleared.transactionCategorization).toBeNull()
    expect(
      await ctx.dataSource.getRepository('transactionsCategorization').count()
    ).toBe(0)
  })

  it('clears the name with null or an empty string', async () => {
    await useCase.execute(transactionId, { name: 'Pizza' })
    expect((await useCase.execute(transactionId, { name: ' ' })).name).toBe(
      null
    )
    await useCase.execute(transactionId, { name: 'Pizza' })
    expect((await useCase.execute(transactionId, { name: null })).name).toBe(
      null
    )
  })

  it('rejects unknown categories and bad names', async () => {
    await expect(
      useCase.execute(transactionId, {
        categoryId: '00000000-0000-0000-0000-000000000000',
      })
    ).rejects.toThrow(EntityNotFoundException)
    await expect(useCase.execute(transactionId, { name: 3 })).rejects.toThrow(
      BadRequestException
    )
    await expect(
      useCase.execute('00000000-0000-0000-0000-000000000000', {
        name: 'x',
      })
    ).rejects.toThrow(EntityNotFoundException)
  })
})
