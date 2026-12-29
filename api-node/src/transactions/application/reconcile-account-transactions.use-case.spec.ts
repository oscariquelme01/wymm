import { TestContext } from 'src/test/test-context'
import { TransactionData } from 'src/banking/domain/IBanking-provider.interface'
import { ReconcileAccountTransactionsUseCase } from './reconcile-account-transactions.use-case'
import { TypeOrmAnalyticsReadModel } from 'src/analytics/infrastructure/typeorm-analytics-read-model'
import { buildUnits } from 'src/analytics/domain/units'

/**
 * Same scenarios as reconcile.spec.ts, but through Postgres: checks that what
 * the user attached to a row (its categorization) survives reconciliation, and
 * that missing rows really disappear from listings and totals.
 */
describe('ReconcileAccountTransactionsUseCase (Postgres)', () => {
  let ctx: TestContext
  let useCase: ReconcileAccountTransactionsUseCase
  let accountId: string

  const DAY = 24 * 60 * 60 * 1000
  const T0 = new Date('2026-12-10T12:00:00Z')
  const at = (days: number) => new Date(T0.getTime() + days * DAY)
  const sync = (incoming: TransactionData[], now: Date) =>
    useCase.execute(accountId, incoming, { windowStart: '2026-11-26', now })

  const iceCream = (
    overrides: Partial<TransactionData> = {}
  ): TransactionData => ({
    status: 'BOOK',
    amount: 6.47,
    currency: 'EUR',
    direction: 'DBIT',
    bookingDate: '2026-12-09',
    valueDate: '2026-12-07',
    description: 'PAGO MOVIL EN MC DONALDS COSL, COSLADA ES, TARJ. :*177908',
    ...overrides,
  })

  const categorize = async (transactionId: string) => {
    const category = await ctx.seedCategory({ name: 'Food' })
    await ctx.dataSource.getRepository('transactionsCategorization').save({
      transaction: { id: transactionId },
      category: { id: category.id },
    })
  }
  const categorizationCount = () =>
    ctx.dataSource.getRepository('transactionsCategorization').count()

  beforeAll(async () => {
    ctx = await TestContext.create()
    useCase = new ReconcileAccountTransactionsUseCase(
      ctx.transactions,
      ctx.groups
    )
  }, 120_000)

  afterAll(async () => {
    await ctx?.destroy()
  })

  beforeEach(async () => {
    await ctx.clean()
    accountId = (await ctx.seedAccount()).id!
  })

  it('keeps the categorization when a provisional row gets its bank id', async () => {
    const first = await sync([iceCream()], T0)
    const rowId = first.inserted[0].transaction.id!
    await categorize(rowId)

    const second = await sync([iceCream({ entryReference: 'R1' })], at(2))
    expect(second.plan.updates.map((u) => u.reason)).toEqual(['fingerprint'])
    expect(second.inserted).toHaveLength(0)

    const rows = await ctx.transactions.findAll({ accountId })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: rowId,
      entryReference: 'R1',
      valueDate: '2026-12-07',
      bookingDate: '2026-12-09',
    })
    expect(rows[0].transactionCategorization?.category?.name).toBe('Food')
  })

  it('dissolves a group when the bank removes one of its two members (A3)', async () => {
    const bizum = iceCream({
      entryReference: 'BIZUM',
      direction: 'CRDT',
      amount: 3,
      description: 'BIZUM DE JORGE CONCEPTO helado',
    })
    const first = await sync([iceCream(), bizum], T0)
    const ids = first.inserted.map((row) => row.transaction.id!)
    const group = await ctx.groups.save({ source: 'user' })
    await ctx.transactions.setGroup(ids, group.id!)

    await sync([bizum], at(1)) // the id-less card payment vanished: hidden
    expect(await ctx.groups.count()).toBe(1) // still grouped during grace

    await sync([bizum], at(4.5)) // grace over: deleted
    expect(await ctx.groups.count()).toBe(0)
    const [left] = await ctx.transactions.findAll({ accountId })
    expect(left.entryReference).toBe('BIZUM')
    expect(left.groupId).toBeNull()
  })

  it('stores amounts signed: money out negative, money in positive', async () => {
    await sync(
      [
        iceCream({ entryReference: 'OUT' }),
        iceCream({
          entryReference: 'IN',
          direction: 'CRDT',
          amount: 13.33,
          description: 'BIZUM DE JORGE CONCEPTO Pizza',
        }),
      ],
      T0
    )
    const rows = await ctx.transactions.findAll({ accountId })
    const amountOf = (ref: string) =>
      rows.find((row) => row.entryReference === ref)!.amount
    expect(amountOf('OUT')).toBe(-6.47)
    expect(amountOf('IN')).toBe(13.33)
    expect(
      (await ctx.transactions.findAll({ accountId, direction: 'in' })).map(
        (row) => row.entryReference
      )
    ).toEqual(['IN'])

    // A settled amount change keeps the sign, and re-syncing is still a no-op.
    const settled = await sync(
      [
        iceCream({ entryReference: 'OUT', amount: 7.1 }),
        iceCream({
          entryReference: 'IN',
          direction: 'CRDT',
          amount: 13.33,
          description: 'BIZUM DE JORGE CONCEPTO Pizza',
        }),
      ],
      at(1)
    )
    expect(settled.plan.updates).toHaveLength(1)
    const after = await ctx.transactions.findAll({ accountId })
    expect(after.find((row) => row.entryReference === 'OUT')!.amount).toBe(-7.1)
  })

  it('stores the date it happened and is a no-op when the bank repeats itself', async () => {
    await sync([iceCream({ entryReference: 'R1' })], T0)
    const again = await sync([iceCream({ entryReference: 'R1' })], at(1))
    expect(again.plan).toMatchObject({
      inserts: [],
      updates: [],
      markMissing: [],
      deletes: [],
      unchanged: 1,
    })

    const [row] = await ctx.transactions.findAll({ accountId })
    expect(row.date.toISOString().slice(0, 10)).toBe('2026-12-07')
  })

  it('hides a cancelled provisional row from listings and totals, then deletes it with its categorization', async () => {
    const first = await sync([iceCream()], T0)
    await categorize(first.inserted[0].transaction.id!)

    await sync([], at(1))
    expect(await ctx.transactions.findAll({ accountId })).toHaveLength(0)
    const analyticsRows = await new TypeOrmAnalyticsReadModel(
      ctx.dataSource
    ).findRows({})
    expect(buildUnits(analyticsRows)).toEqual([]) // nothing counts in totals
    expect(await ctx.transactions.count()).toBe(1) // still stored, in its grace period

    const last = await sync([], at(4.5))
    expect(last.plan.deletes).toHaveLength(1)
    expect(await ctx.transactions.count()).toBe(0)
    expect(await categorizationCount()).toBe(0)
  })

  it('backfills rows stored before reconciliation (no fingerprint, booking date as date)', async () => {
    await ctx.seedTransaction(accountId, {
      entryReference: 'R1',
      bankStatus: 'BOOK',
      fingerprint: null,
      amount: -6.47,
      date: new Date('2026-12-09T00:00:00Z'),
    })

    const result = await sync([iceCream({ entryReference: 'R1' })], T0)
    expect(result.plan.updates.map((u) => u.reason)).toEqual([
      'entry_reference',
    ])

    const [row] = await ctx.transactions.findAll({ accountId })
    expect(row.fingerprint).toContain('MC DONALDS COSL')
    expect(row.date.toISOString().slice(0, 10)).toBe('2026-12-07') // moved from booking to value date
  })

  it('refuses two rows with the same entryReference in one account', async () => {
    await ctx.seedTransaction(accountId, { entryReference: 'SAME' })
    await expect(
      ctx.seedTransaction(accountId, { entryReference: 'SAME' })
    ).rejects.toThrow()

    const otherAccount = await ctx.seedAccount()
    await expect(
      ctx.seedTransaction(otherAccount.id!, { entryReference: 'SAME' })
    ).resolves.toBeDefined()
  })

  it('updates bank data without touching the user name', async () => {
    const first = await sync([iceCream()], T0)
    const id = first.inserted[0].transaction.id!
    await ctx.transactions.update({ id }, { name: 'Ice cream with friends' })
    await sync(
      [iceCream({ entryReference: 'R1', bookingDate: '2026-12-10' })],
      at(1)
    )
    await sync(
      [
        iceCream({
          entryReference: 'R1',
          bookingDate: '2026-12-11',
          description: 'PAGO MOVIL EN MC DONALDS COSLADA',
        }),
      ],
      at(2)
    )
    const row = await ctx.transactions.findOneBy({ id })
    expect(row).toMatchObject({
      name: 'Ice cream with friends',
      description: 'PAGO MOVIL EN MC DONALDS COSLADA',
      bookingDate: '2026-12-11',
      entryReference: 'R1',
    })
  })

  it('dry run never calls write methods', async () => {
    const save = jest.spyOn(ctx.transactions, 'save')
    const update = jest.spyOn(ctx.transactions, 'update')
    const remove = jest.spyOn(ctx.transactions, 'delete')
    try {
      const result = await useCase.execute(accountId, [iceCream()], {
        windowStart: null,
        now: T0,
        dryRun: true,
      })
      expect(result.plan.inserts).toHaveLength(1)
      expect(save).not.toHaveBeenCalled()
      expect(update).not.toHaveBeenCalled()
      expect(remove).not.toHaveBeenCalled()
    } finally {
      jest.restoreAllMocks()
    }
  })
})
