import { TestContext } from 'src/test/test-context'
import { SuggestTransactionsUseCase } from './suggest-transactions.use-case'
import { TypeOrmCatchUpReadModel } from '../infrastructure/typeorm-catch-up-read-model'
import { TypeORMTransactionSuggestionsRepository } from '../infrastructure/typeorm-transaction-suggestions.repository'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { TransactionSuggester } from '../domain/transaction-suggester.interface'
import { SuggestionInput } from '../domain/suggestions'

/** A fake LLM: suggests "Food & Dining" for everything it's asked. */
class FakeSuggester implements TransactionSuggester {
  enabled = true
  calls: SuggestionInput[][] = []
  failNext = false
  constructor(private readonly categoryId: () => string) {}

  suggest(_prompt: string, items: SuggestionInput[]) {
    this.calls.push(items)
    if (this.failNext) {
      this.failNext = false
      return Promise.reject(new Error('rate limited'))
    }
    return Promise.resolve({
      suggestions: items.map((item) => ({
        id: item.id,
        name: 'Somewhere',
        categoryId: this.categoryId(),
        confidence: 'medium',
        reasoning: 'Sounds like food.',
      })),
    })
  }
}

describe('SuggestTransactionsUseCase (Postgres, fake LLM)', () => {
  let ctx: TestContext
  let suggester: FakeSuggester
  let useCase: SuggestTransactionsUseCase
  let food: string
  let accountId: string
  const suggestions = () =>
    ctx.dataSource
      .getRepository<{
        transactionId: string
        categoryId: string | null
      }>('transactionSuggestions')
      .find()

  beforeAll(async () => {
    ctx = await TestContext.create()
    suggester = new FakeSuggester(() => food)
    useCase = new SuggestTransactionsUseCase(
      new TypeOrmCatchUpReadModel(ctx.dataSource),
      suggester,
      new TypeORMTransactionSuggestionsRepository(ctx.dataSource),
      new TypeORMCategoriesRepository(ctx.dataSource)
    )
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    suggester.calls = []
    suggester.enabled = true
    food = await ctx.rootId('food_dining')
    accountId = (await ctx.seedAccount()).id!
  })

  it('fills unreviewed ungrouped transactions without a suggestion, masked', async () => {
    const card = await ctx.seedTransaction(accountId, {
      amount: -12,
      description: 'PAGO EN BAR PEPE TARJ. :*177908',
      creditorName: 'BAR PEPE',
    })
    const reviewed = await ctx.seedTransaction(accountId)
    await ctx.dataSource.getRepository('transactionsCategorization').save({
      transaction: { id: reviewed.id },
      category: { id: food },
    })
    const a = await ctx.seedTransaction(accountId)
    const b = await ctx.seedTransaction(accountId, { amount: 5 })
    const grouped = await ctx.groups.save({ categoryId: null })
    await ctx.transactions.setGroup([a.id!, b.id!], grouped.id!)

    expect(await useCase.execute()).toBe(1)
    expect(suggester.calls).toEqual([
      [
        {
          id: card.id,
          amount: -12,
          date: '2025-03-15',
          description: 'PAGO EN BAR PEPE TARJ. :*…',
          counterpartyName: 'BAR PEPE',
        },
      ],
    ])
    expect(await suggestions()).toMatchObject([
      { transactionId: card.id, categoryId: food },
    ])

    // Already suggested: not asked again.
    expect(await useCase.execute()).toBe(0)
    expect(suggester.calls).toHaveLength(1)
  })

  it('only the given ids; batches of 50; a failed batch is skipped', async () => {
    const ids: string[] = []
    for (let i = 0; i < 51; i++)
      ids.push((await ctx.seedTransaction(accountId)).id!)
    const notAsked = await ctx.seedTransaction(accountId)

    suggester.failNext = true
    expect(await useCase.execute(ids)).toBe(1)
    expect(suggester.calls.map((batch) => batch.length)).toEqual([50, 1])
    expect(
      (await suggestions()).some((s) => s.transactionId === notAsked.id)
    ).toBe(false)
  })

  it('does nothing when disabled or given no ids', async () => {
    await ctx.seedTransaction(accountId)
    suggester.enabled = false
    expect(await useCase.execute()).toBe(0)
    suggester.enabled = true
    expect(await useCase.execute([])).toBe(0)
    expect(suggester.calls).toHaveLength(0)
  })
})
