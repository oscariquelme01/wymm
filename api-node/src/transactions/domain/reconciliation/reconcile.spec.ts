import { TransactionData } from 'src/banking/domain/IBanking-provider.interface'
import { toBankFields } from './bank-fields'
import {
  reconcile,
  ReconcileOptions,
  ReconcilePlan,
  StoredRow,
} from './reconcile'

/**
 * Scenario tests: each describes a bank behaviour, not a specific bank.
 * `Ledger` plays the database so a scenario can span several syncs.
 */

const DAY = 24 * 60 * 60 * 1000
const T0 = new Date('2026-12-10T12:00:00Z')
const at = (days: number) => new Date(T0.getTime() + days * DAY)
const WINDOW = '2026-11-26' // 14 days before T0

const MCD = 'PAGO MOVIL EN MC DONALDS COSL, COSLADA ES, TARJ. :*123456'
const COFFEE = 'PAGO MOVIL EN SESIMBRA & COFF, COSLADA ES, TARJ. :*123456'
const DINNER = 'PAGO MOVIL EN NAP - NEAPOLITA, MADRID ES, TARJ. :*123456'

function bank(overrides: Partial<TransactionData> = {}): TransactionData {
  return {
    status: 'BOOK',
    amount: 6.47,
    currency: 'EUR',
    direction: 'DBIT',
    bookingDate: '2026-12-09',
    valueDate: '2026-12-07',
    description: MCD,
    ...overrides,
  }
}

class Ledger {
  rows: StoredRow[] = []
  private seq = 0

  seed(tx: TransactionData, overrides: Partial<StoredRow> = {}): StoredRow {
    const row = { ...this.rowFrom(tx, T0), ...overrides }
    this.rows.push(row)
    return row
  }

  sync(
    incoming: TransactionData[],
    now: Date,
    opts: Partial<ReconcileOptions> = {}
  ): ReconcilePlan {
    const plan = reconcile(this.rows, incoming, {
      now,
      windowStart: WINDOW,
      ...opts,
    })
    this.apply(plan, now)
    return plan
  }

  byId(id: string) {
    return this.rows.find((r) => r.id === id)
  }

  private rowFrom(tx: TransactionData, now: Date): StoredRow {
    const f = toBankFields(tx, now)
    this.seq++
    return {
      id: `row-${this.seq}`,
      entryReference: f.entryReference,
      bankStatus: f.bankStatus,
      fingerprint: f.fingerprint,
      amount: f.amount,
      currency: f.currency,
      date: f.date,
      creditorName: f.creditorName,
      debtorName: f.debtorName,
      missingSince: null,
      createdAt: new Date(now.getTime() + this.seq), // keeps insertion order
    }
  }

  private apply(plan: ReconcilePlan, now: Date) {
    const deleted = new Set(plan.deletes)
    this.rows = this.rows.filter((r) => !deleted.has(r.id))
    for (const id of plan.markMissing) this.byId(id)!.missingSince = now
    for (const id of plan.restores) this.byId(id)!.missingSince = null
    for (const { id, fields } of plan.updates) {
      Object.assign(this.byId(id)!, {
        entryReference: fields.entryReference,
        bankStatus: fields.bankStatus,
        fingerprint: fields.fingerprint,
        amount: fields.amount,
        currency: fields.currency,
        date: fields.date,
        creditorName: fields.creditorName,
        debtorName: fields.debtorName,
        missingSince: null,
      })
    }
    for (const fields of plan.inserts) {
      this.seq++
      this.rows.push({
        id: `row-${this.seq}`,
        entryReference: fields.entryReference,
        bankStatus: fields.bankStatus,
        fingerprint: fields.fingerprint,
        amount: fields.amount,
        currency: fields.currency,
        date: fields.date,
        creditorName: fields.creditorName,
        debtorName: fields.debtorName,
        missingSince: null,
        createdAt: new Date(now.getTime() + this.seq),
      })
    }
  }
}

const summary = (p: ReconcilePlan) => ({
  inserts: p.inserts.length,
  updates: p.updates.map((u) => u.reason),
  restores: p.restores.length,
  markMissing: p.markMissing.length,
  deletes: p.deletes.length,
})

describe('reconcile', () => {
  let ledger: Ledger
  beforeEach(() => {
    ledger = new Ledger()
  })

  describe('settled rows (with entry_reference)', () => {
    it('inserts a new booked transaction', () => {
      const plan = ledger.sync([bank({ entryReference: 'A' })], T0)
      expect(summary(plan)).toEqual({
        inserts: 1,
        updates: [],
        restores: 0,
        markMissing: 0,
        deletes: 0,
      })
      expect(plan.inserts[0]).toMatchObject({
        entryReference: 'A',
        date: '2026-12-07',
        bookingDate: '2026-12-09',
      })
    })

    it('does nothing when the same transaction comes back unchanged', () => {
      ledger.sync([bank({ entryReference: 'A' })], T0)
      const plan = ledger.sync([bank({ entryReference: 'A' })], at(1))
      expect(summary(plan)).toEqual({
        inserts: 0,
        updates: [],
        restores: 0,
        markMissing: 0,
        deletes: 0,
      })
      expect(plan.unchanged).toBe(1)
    })

    it('backfills rows synced before reconciliation existed (no fingerprint yet)', () => {
      ledger.seed(bank({ entryReference: 'A' }), { fingerprint: null })
      const plan = ledger.sync([bank({ entryReference: 'A' })], T0)
      expect(summary(plan).updates).toEqual(['entry_reference'])
    })

    it('never deletes a settled row that vanishes from the feed', () => {
      ledger.sync([bank({ entryReference: 'A' })], T0)
      const p1 = ledger.sync([], at(1))
      const p2 = ledger.sync([], at(10))
      expect(summary(p1)).toEqual({
        inserts: 0,
        updates: [],
        restores: 0,
        markMissing: 0,
        deletes: 0,
      })
      expect(summary(p2)).toEqual({
        inserts: 0,
        updates: [],
        restores: 0,
        markMissing: 0,
        deletes: 0,
      })
      expect(ledger.rows).toHaveLength(1)
    })

    it('does not fingerprint-match a settled row: same fingerprint + different id is a different purchase', () => {
      ledger.sync([bank({ entryReference: 'A' })], T0)
      const plan = ledger.sync(
        [bank({ entryReference: 'A' }), bank({ entryReference: 'B' })],
        at(1)
      )
      expect(summary(plan).inserts).toBe(1)
      expect(ledger.rows).toHaveLength(2)
    })
  })

  describe('pending with an entry_reference (standard PDNG)', () => {
    it('updates in place when it books, even if the amount changed', () => {
      ledger.sync(
        [
          bank({
            entryReference: 'P',
            status: 'PDNG',
            bookingDate: undefined,
            amount: 40,
          }),
        ],
        T0
      )
      const plan = ledger.sync(
        [bank({ entryReference: 'P', status: 'BOOK', amount: 45 })],
        at(2)
      )
      expect(summary(plan).updates).toEqual(['entry_reference'])
      expect(ledger.rows).toHaveLength(1)
      expect(ledger.rows[0]).toMatchObject({ bankStatus: 'BOOK', amount: 45 })
    })

    it('is marked missing when cancelled, then deleted after the grace period', () => {
      ledger.sync([bank({ entryReference: 'P', status: 'PDNG' })], T0)
      expect(summary(ledger.sync([], at(1))).markMissing).toBe(1)
      expect(summary(ledger.sync([], at(2))).deletes).toBe(0) // still in grace
      expect(summary(ledger.sync([], at(4.1))).deletes).toBe(1)
      expect(ledger.rows).toHaveLength(0)
    })

    it('is restored if it comes back within the grace period', () => {
      ledger.sync([bank({ entryReference: 'P', status: 'PDNG' })], T0)
      ledger.sync([], at(1))
      const plan = ledger.sync(
        [bank({ entryReference: 'P', status: 'PDNG' })],
        at(2)
      )
      expect(summary(plan).restores).toBe(1)
      expect(ledger.rows[0].missingSince).toBeNull()
    })
  })

  describe('provisional without an entry_reference', () => {
    it('future-dated BOOK without id: stored now, re-keyed when the id arrives (the McDonalds ice cream)', () => {
      const p1 = ledger.sync([bank()], T0) // BOOK, booking date in the future, no ref
      expect(summary(p1).inserts).toBe(1)
      const id = ledger.rows[0].id

      const p2 = ledger.sync([bank()], at(1)) // unchanged, still no ref
      expect(summary(p2)).toEqual({
        inserts: 0,
        updates: [],
        restores: 0,
        markMissing: 0,
        deletes: 0,
      })

      const p3 = ledger.sync([bank({ entryReference: 'R1' })], at(2)) // settles
      expect(summary(p3).updates).toEqual(['fingerprint'])
      expect(ledger.rows).toHaveLength(1)
      expect(ledger.byId(id)!.entryReference).toBe('R1')
    })

    it('a row that never gets an id keeps matching by fingerprint, without duplicates', () => {
      ledger.sync([bank()], T0)
      ledger.sync([bank()], at(1))
      ledger.sync([bank()], at(2))
      expect(ledger.rows).toHaveLength(1)
    })

    it('two identical purchases on the same day are matched in order', () => {
      const coffee = bank({ description: COFFEE, amount: 1.8 })
      ledger.sync([coffee, coffee], T0)
      expect(ledger.rows).toHaveLength(2)
      const [first, second] = ledger.rows.map((r) => r.id)

      const plan = ledger.sync(
        [
          { ...coffee, entryReference: 'C1' },
          { ...coffee, entryReference: 'C2' },
        ],
        at(2)
      )
      expect(summary(plan)).toMatchObject({
        inserts: 0,
        updates: ['fingerprint', 'fingerprint'],
      })
      expect(ledger.byId(first)!.entryReference).toBe('C1')
      expect(ledger.byId(second)!.entryReference).toBe('C2')
    })

    it('settles with a different amount (tip): paired as near identical, categorization keeps its row', () => {
      ledger.sync(
        [
          bank({
            description: DINNER,
            amount: 40,
            valueDate: '2026-12-06',
            bookingDate: undefined,
          }),
        ],
        T0
      )
      const id = ledger.rows[0].id

      const plan = ledger.sync(
        [
          bank({
            description: DINNER,
            amount: 45,
            valueDate: '2026-12-06',
            entryReference: 'D1',
          }),
        ],
        at(2)
      )
      expect(summary(plan)).toEqual({
        inserts: 0,
        updates: ['near_identical'],
        restores: 0,
        markMissing: 0,
        deletes: 0,
      })
      expect(ledger.byId(id)).toMatchObject({
        amount: 45,
        entryReference: 'D1',
      })
    })

    it('vanishes one sync before the settled version appears: the missing row is still paired', () => {
      ledger.sync(
        [bank({ description: DINNER, amount: 40, valueDate: '2026-12-06' })],
        T0
      )
      const id = ledger.rows[0].id

      expect(summary(ledger.sync([], at(1))).markMissing).toBe(1)
      const plan = ledger.sync(
        [
          bank({
            description: DINNER,
            amount: 45,
            valueDate: '2026-12-06',
            entryReference: 'D1',
          }),
        ],
        at(2)
      )
      expect(summary(plan).updates).toEqual(['near_identical'])
      expect(ledger.byId(id)).toMatchObject({
        amount: 45,
        entryReference: 'D1',
        missingSince: null,
      })
    })

    it('a missing row still pairs after the moving window has passed its date', () => {
      // Dated just inside the window margin, so it can be marked missing...
      ledger.sync(
        [bank({ description: DINNER, amount: 40, valueDate: '2026-11-30' })],
        T0
      )
      const id = ledger.rows[0].id
      expect(summary(ledger.sync([], at(1))).markMissing).toBe(1)

      // ...then the window moves forward and no longer covers it; the settled version must still find it.
      const plan = ledger.sync(
        [
          bank({
            description: DINNER,
            amount: 45,
            valueDate: '2026-11-30',
            entryReference: 'D1',
          }),
        ],
        at(2),
        { windowStart: '2026-11-28' }
      )
      expect(summary(plan).updates).toEqual(['near_identical'])
      expect(ledger.byId(id)).toMatchObject({
        amount: 45,
        entryReference: 'D1',
      })
    })

    it('a cancelled pre-authorisation is deleted after the grace period', () => {
      ledger.sync(
        [bank({ amount: 100, description: 'REPSOL ESTACION 1234' })],
        T0
      )
      expect(summary(ledger.sync([], at(1))).markMissing).toBe(1)
      expect(summary(ledger.sync([], at(4.5))).deletes).toBe(1)
    })

    it('ambiguous pairing does nothing clever: delete + insert instead of guessing', () => {
      const coffee = bank({ description: COFFEE, amount: 1.8 })
      ledger.sync([coffee, coffee], T0)

      // both vanish; two settle with different amounts -> no mutual best
      const plan = ledger.sync(
        [
          { ...coffee, amount: 2.0, entryReference: 'C1' },
          { ...coffee, amount: 2.2, entryReference: 'C2' },
        ],
        at(1)
      )
      expect(summary(plan)).toMatchObject({
        inserts: 2,
        updates: [],
        markMissing: 2,
      })
    })

    it('rows outside the fetched window are never marked missing', () => {
      ledger.seed(bank({ valueDate: '2026-11-20', bookingDate: '2026-11-21' })) // before WINDOW
      ledger.seed(bank({ valueDate: '2026-11-27', bookingDate: '2026-11-28' })) // within margin of WINDOW
      const plan = ledger.sync([], T0)
      expect(summary(plan).markMissing).toBe(0)
    })

    it('a full-history fetch (no window) covers every row', () => {
      ledger.seed(bank({ valueDate: '2025-01-01', bookingDate: '2025-01-02' }))
      expect(
        summary(ledger.sync([], T0, { windowStart: null })).markMissing
      ).toBe(1)
    })
  })

  describe('near-identical thresholds', () => {
    // A provisional row that vanishes, and one candidate that arrives in the same sync.
    const pairs = (arrival: Partial<TransactionData>) => {
      const l = new Ledger()
      l.sync(
        [bank({ description: DINNER, amount: 40, valueDate: '2026-12-06' })],
        T0
      )
      const plan = l.sync(
        [
          bank({
            description: DINNER,
            amount: 40,
            valueDate: '2026-12-06',
            entryReference: 'X',
            ...arrival,
          }),
        ],
        at(1)
      )
      return (
        plan.updates.length === 1 && plan.updates[0].reason === 'near_identical'
      )
    }

    it('date: within 3 days pairs, 4 days does not', () => {
      expect(pairs({ valueDate: '2026-12-09', amount: 41 })).toBe(true)
      expect(pairs({ valueDate: '2026-12-10', amount: 41 })).toBe(false)
    })

    it('amount: 0.2x..2x pairs, outside does not', () => {
      expect(pairs({ amount: 80 })).toBe(true)
      expect(pairs({ amount: 80.4 })).toBe(false)
      expect(pairs({ amount: 8 })).toBe(true)
      expect(pairs({ amount: 7.9 })).toBe(false)
    })

    it('description: similarity >= 0.6 pairs, below does not', () => {
      // DINNER normalizes to 7 words: PAGO MOVIL EN NAP NEAPOLITA MADRID ES
      // 6 shared + 3 new words -> 6/10 = 0.6
      expect(
        pairs({
          amount: 41,
          description: 'PAGO MOVIL EN NAP NEAPOLITA MADRID AAA BBB CCC',
        })
      ).toBe(true)
      // 6 shared + 4 new words -> 6/11 ≈ 0.545
      expect(
        pairs({
          amount: 41,
          description: 'PAGO MOVIL EN NAP NEAPOLITA MADRID AAA BBB CCC DDD',
        })
      ).toBe(false)
    })

    it('direction and currency must match', () => {
      expect(pairs({ amount: 41, direction: 'CRDT' })).toBe(false)
      expect(pairs({ amount: 41, currency: 'USD' })).toBe(false)
    })

    it('prefers the structured counterparty name over the free-text description when both sides have one', () => {
      const l = new Ledger()
      l.sync(
        [
          bank({
            description: 'COMPRA TARJETA 1234',
            creditorName: 'Neapolitan Pizza SL',
            amount: 40,
          }),
        ],
        T0
      )
      const plan = l.sync(
        [
          bank({
            description: 'PAGO EN COMERCIO',
            creditorName: 'NEAPOLITAN PIZZA S.L.',
            amount: 44,
            entryReference: 'N1',
          }),
        ],
        at(1)
      )
      expect(summary(plan).updates).toEqual(['near_identical'])
    })
  })

  describe('feed anomalies', () => {
    it('counts an identical repeated bank ID once', () => {
      const plan = ledger.sync(
        [bank({ entryReference: 'DUP' }), bank({ entryReference: 'DUP' })],
        T0
      )
      expect(plan.inserts.map((i) => i.entryReference)).toEqual(['DUP'])
      expect(plan.warnings).toHaveLength(1)
    })
    it('rejects conflicting bank IDs instead of inventing new transactions', () => {
      expect(() =>
        ledger.sync(
          [
            bank({ entryReference: 'DUP' }),
            bank({ entryReference: 'DUP', amount: 3 }),
          ],
          T0
        )
      ).toThrow('Conflicting rows')
    })
    it('rejects undated or invalid movements rather than synthesizing changing identities', () => {
      expect(() =>
        ledger.sync(
          [bank({ bookingDate: undefined, valueDate: undefined })],
          T0
        )
      ).toThrow('date')
      expect(() => ledger.sync([bank({ amount: NaN })], T0)).toThrow('amount')
    })
  })
})
