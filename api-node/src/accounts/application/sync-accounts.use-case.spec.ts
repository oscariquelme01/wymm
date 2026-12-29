import { TestContext } from 'src/test/test-context'
import {
  GetTransactionsOptions,
  IBankingProvider,
  TransactionData,
} from 'src/banking/domain/IBanking-provider.interface'
import { TypeOrmTransactionManager } from 'src/db/infrastructure/typeorm-transaction-manager'
import { ReconcileAccountTransactionsUseCase } from 'src/transactions/application/reconcile-account-transactions.use-case'
import { TypeORMTransactionsRepository } from 'src/transactions/infrastructure/typeorm-transactions.repository'
import { DetectTransferUseCase } from './detect-transfer.use-case'
import { TypeORMCategoriesRepository } from 'src/categories/infrastructure/typeorm-categories.repository'
import { TransactionGroupsService } from 'src/transactions/application/transaction-groups.service'
import { TypeOrmUnitOfWork } from 'src/db/infrastructure/typeorm-unit-of-work'
import SyncAccountsUseCase, { syncWindowStart } from './sync-accounts.use-case'
import { SuggestTransactionsUseCase } from 'src/catch-up/application/suggest-transactions.use-case'
import { CatchUpService } from 'src/catch-up/application/catch-up.service'
import { PushService } from 'src/push/application/push.service'

class FakeBank implements Partial<IBankingProvider> {
  calls: Array<{
    accountExternalId: string
    options?: GetTransactionsOptions
  }> = []
  feeds = new Map<string, TransactionData[] | Error>()
  balanceError: Error | null = null

  getTransactions(accountExternalId: string, options?: GetTransactionsOptions) {
    this.calls.push({ accountExternalId, options })
    const feed = this.feeds.get(accountExternalId) ?? []
    if (feed instanceof Error) return Promise.reject(feed)
    return Promise.resolve(feed)
  }

  getBalance() {
    if (this.balanceError) return Promise.reject(this.balanceError)
    return Promise.resolve({ amount: 123.45, currency: 'EUR' })
  }
}

const tx = (overrides: Partial<TransactionData> = {}): TransactionData => ({
  entryReference: 'R1',
  status: 'BOOK',
  amount: 10,
  currency: 'EUR',
  direction: 'DBIT',
  bookingDate: '2026-12-08',
  valueDate: '2026-12-07',
  description: 'PAGO MOVIL EN SOMEWHERE',
  ...overrides,
})

describe('SyncAccountsUseCase (Postgres, fake bank)', () => {
  let ctx: TestContext
  let bank: FakeBank
  let suggest: { execute: jest.Mock }
  let catchUp: { count: jest.Mock }
  let push: { sendToAll: jest.Mock }
  let useCase: SyncAccountsUseCase

  beforeAll(async () => {
    ctx = await TestContext.create()
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    bank = new FakeBank()
    suggest = { execute: jest.fn().mockResolvedValue(0) }
    catchUp = { count: jest.fn().mockResolvedValue({ count: 0 }) }
    push = { sendToAll: jest.fn().mockResolvedValue(undefined) }
    const categories = new TypeORMCategoriesRepository(ctx.dataSource)
    useCase = new SyncAccountsUseCase(
      new ReconcileAccountTransactionsUseCase(ctx.transactions, ctx.groups),
      new DetectTransferUseCase(
        ctx.transactions,
        ctx.accounts,
        categories,
        new TransactionGroupsService(
          ctx.groups,
          ctx.transactions,
          categories,
          new TypeOrmUnitOfWork(ctx.dataSource)
        )
      ),
      new TypeOrmTransactionManager(ctx.dataSource),
      bank as unknown as IBankingProvider,
      ctx.accounts,
      suggest as unknown as SuggestTransactionsUseCase,
      catchUp as unknown as CatchUpService,
      push as unknown as PushService
    )
  })

  it('every sync, including the first, fetches the calendar window', async () => {
    const account = await ctx.seedAccount({ externalId: 'eb-1' })
    bank.feeds.set('eb-1', [tx()])

    const expectedFrom = syncWindowStart(new Date())
    const first = await useCase.execute()
    expect(bank.calls[0].options?.from?.toISOString().slice(0, 10)).toBe(
      expectedFrom
    )
    expect(first.accounts[0]).toMatchObject({
      windowStart: expectedFrom,
      inserted: 1,
    })
    expect(
      Number((await ctx.accounts.findOneBy({ id: account.id }))!.balance)
    ).toBe(123.45)

    // Suggestions are asked for the rows this sync inserted, after commit.
    const [inserted] = await ctx.transactions.find()
    expect(suggest.execute).toHaveBeenCalledWith([inserted.id])

    await useCase.execute()
    expect(bank.calls[1].options?.from?.toISOString().slice(0, 10)).toBe(
      expectedFrom
    )
    expect(await ctx.transactions.count()).toBe(1)
    expect(suggest.execute).toHaveBeenCalledTimes(1) // nothing new: not asked
  })

  it('notifies what is waiting, once per sync, only after new rows arrive', async () => {
    await ctx.seedAccount({ externalId: 'eb-1' })
    await ctx.seedAccount({ externalId: 'eb-2' })
    bank.feeds.set('eb-1', [tx()])
    bank.feeds.set('eb-2', [tx({ entryReference: 'R2' })])
    catchUp.count.mockResolvedValue({ count: 2 })

    await useCase.execute()
    expect(push.sendToAll).toHaveBeenCalledTimes(1)
    expect(push.sendToAll).toHaveBeenCalledWith({
      title: 'WIMM',
      body: '2 to catch up',
      url: '/catch-up',
    })
    // After the suggestions step.
    expect(suggest.execute.mock.invocationCallOrder.at(-1)).toBeLessThan(
      push.sendToAll.mock.invocationCallOrder[0]
    )

    await useCase.execute() // nothing new
    expect(push.sendToAll).toHaveBeenCalledTimes(1)

    bank.feeds.set('eb-1', [tx(), tx({ entryReference: 'R3' })])
    catchUp.count.mockResolvedValue({ count: 0 }) // new, but nothing waiting
    await useCase.execute()
    expect(push.sendToAll).toHaveBeenCalledTimes(1)

    bank.feeds.set('eb-1', [
      tx(),
      tx({ entryReference: 'R3' }),
      tx({ entryReference: 'R4' }),
    ])
    catchUp.count.mockRejectedValue(new Error('db down')) // never fails the sync
    await expect(useCase.execute()).resolves.toMatchObject({
      newTransactions: 1,
    })
  })

  it('dry run reports the plan but writes nothing', async () => {
    const account = await ctx.seedAccount({ externalId: 'eb-1' })
    bank.feeds.set('eb-1', [tx(), tx({ entryReference: 'R2', amount: 5 })])

    const result = await useCase.execute({ dryRun: true })
    expect(result.accounts[0]).toMatchObject({ inserted: 2 })
    expect(result.accounts[0].plan?.inserts).toHaveLength(2)

    expect(await ctx.transactions.count()).toBe(0)
    expect(suggest.execute).not.toHaveBeenCalled()
    expect(push.sendToAll).not.toHaveBeenCalled()
    expect(
      Number((await ctx.accounts.findOneBy({ id: account.id }))!.balance)
    ).toBe(1000) // seeded value: balances are not synced on dry runs
  })

  it('one failing account does not block the others', async () => {
    await ctx.seedAccount({ name: 'Broken', externalId: 'eb-broken' })
    await ctx.seedAccount({ name: 'Fine', externalId: 'eb-fine' })
    bank.feeds.set('eb-broken', new Error('rate limited (429)'))
    bank.feeds.set('eb-fine', [tx()])

    const result = await useCase.execute()
    expect(result.accountsSynced).toBe(1)
    expect(result.errors).toEqual(['Broken: rate limited (429)'])
    expect(await ctx.transactions.count()).toBe(1)
  })

  it('a failed balance fetch does not undo the transaction sync', async () => {
    await ctx.seedAccount({ externalId: 'eb-1' })
    bank.feeds.set('eb-1', [tx()])
    bank.balanceError = new Error('balances unavailable')

    const result = await useCase.execute()
    expect(result.errors).toEqual([])
    expect(await ctx.transactions.count()).toBe(1)
  })

  it('syncs a single account by id, and rejects unknown ids', async () => {
    const one = await ctx.seedAccount({ externalId: 'eb-1' })
    await ctx.seedAccount({ externalId: 'eb-2' })

    await useCase.execute({ accountId: one.id })
    expect(bank.calls.map((c) => c.accountExternalId)).toEqual(['eb-1'])

    await expect(
      useCase.execute({ accountId: '00000000-0000-0000-0000-000000000000' })
    ).rejects.toThrow('not found')
  })

  it('rejects overlapping syncs and releases the guard when the first finishes', async () => {
    await ctx.seedAccount({ externalId: 'eb-1' })
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    jest.spyOn(bank, 'getTransactions').mockImplementationOnce(async () => {
      await gate
      return []
    })
    const first = useCase.execute({ dryRun: true })
    await expect(useCase.execute()).rejects.toThrow('already running')
    release()
    await first
    await expect(useCase.execute({ dryRun: true })).resolves.toMatchObject({
      accountsSynced: 1,
    })
  })

  describe('transfers between own accounts', () => {
    const transferOut = tx({
      entryReference: 'OUT-1',
      amount: 500,
      direction: 'DBIT',
      description: 'TRANSFERENCIA A OSCAR RIQUELME JATO',
    })
    const transferIn = tx({
      entryReference: 'IN-1',
      amount: 500,
      direction: 'CRDT',
      valueDate: '2026-12-08',
      description: 'TRANSFERENCIA DE OSCAR RIQUELME JATO',
    })
    const groupRows = () =>
      ctx.dataSource.query<
        Array<{ source: string; systemKey: string; anchor: string }>
      >(
        `SELECT g.source, c."systemKey", t."entryReference" AS anchor
         FROM "transactionGroups" g
         JOIN categories c ON c.id = g."categoryId"
         JOIN transactions t ON t.id = g."anchorTransactionId"`
      )

    it('groups both legs into Transfers, the outgoing leg as main', async () => {
      await ctx.seedAccount({ name: 'Santander', externalId: 'eb-a' })
      await ctx.seedAccount({ name: 'BBVA', externalId: 'eb-b' })
      bank.feeds.set('eb-a', [transferOut])
      bank.feeds.set('eb-b', [transferIn])

      await useCase.execute()

      expect(await groupRows()).toEqual([
        { source: 'transfer', systemKey: 'transfers', anchor: 'OUT-1' },
      ])
      const rows = await ctx.presentTransactions()
      expect(new Set(rows.map((row) => row.groupId)).size).toBe(1)
    })

    it('pairs a leg that arrives in a later sync', async () => {
      await ctx.seedAccount({ name: 'Santander', externalId: 'eb-a' })
      await ctx.seedAccount({ name: 'BBVA', externalId: 'eb-b' })
      bank.feeds.set('eb-a', [transferOut])
      await useCase.execute()
      expect(await groupRows()).toEqual([])

      bank.feeds.set('eb-b', [transferIn])
      await useCase.execute()
      expect(await groupRows()).toHaveLength(1)

      await useCase.execute() // idempotent: nothing new, no second group
      expect(await groupRows()).toHaveLength(1)
    })

    it('does not guess between two possible legs', async () => {
      await ctx.seedAccount({ name: 'Santander', externalId: 'eb-a' })
      await ctx.seedAccount({ name: 'BBVA', externalId: 'eb-b' })
      bank.feeds.set('eb-a', [transferOut])
      bank.feeds.set('eb-b', [
        transferIn,
        { ...transferIn, entryReference: 'IN-2' },
      ])
      await useCase.execute()
      expect(await groupRows()).toEqual([])
    })

    it('does not pair two payments going the same way', async () => {
      await ctx.seedAccount({ name: 'Santander', externalId: 'eb-a' })
      await ctx.seedAccount({ name: 'BBVA', externalId: 'eb-b' })
      bank.feeds.set('eb-a', [transferOut])
      bank.feeds.set('eb-b', [{ ...transferOut, entryReference: 'OUT-2' }])
      await useCase.execute()
      expect(await groupRows()).toEqual([])
    })
  })

  it('rolls back the whole account if a write fails halfway', async () => {
    await ctx.seedAccount({ externalId: 'eb-1' })
    bank.feeds.set('eb-1', [tx(), tx({ entryReference: 'R2', amount: 5 })])
    // Un-spied twin; it still joins the sync's DB transaction (AsyncLocalStorage).
    const realRepo = new TypeORMTransactionsRepository(ctx.dataSource)
    const save = jest
      .spyOn(ctx.transactions, 'save')
      .mockImplementationOnce((entity) => realRepo.save(entity)) // first insert succeeds...
      .mockRejectedValueOnce(new Error('write failed')) // ...second fails
    try {
      const result = await useCase.execute()
      expect(save).toHaveBeenCalledTimes(2)
      expect(result.errors).toContain('Test Account: write failed')
      expect(await ctx.transactions.count()).toBe(0) // first insert rolled back
    } finally {
      save.mockRestore()
    }
  })
})

describe('sync window calendar (Europe/Madrid)', () => {
  it.each([
    ['2026-12-08T12:00:00Z', '2026-11-24'], // Tuesday
    ['2026-12-13T12:00:00Z', '2026-09-14'], // Sunday
    ['2026-12-12T22:59:00Z', '2026-11-28'], // Saturday in Madrid
    ['2026-12-12T23:00:00Z', '2026-09-14'], // Sunday midnight in Madrid
    ['2026-12-13T23:00:00Z', '2026-11-30'], // Monday midnight
    ['2026-07-11T22:00:00Z', '2026-04-13'], // Sunday midnight, summer time
  ])('%s starts at %s', (now, expected) => {
    expect(syncWindowStart(new Date(now))).toBe(expected)
  })
})
