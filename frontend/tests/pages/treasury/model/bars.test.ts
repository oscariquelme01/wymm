import { describe, expect, it } from 'vitest'
import { treasurySchema } from '@entities/treasury'
import { balanceBar, earnedBar, monthColumns, percent, stack, vatBar } from '@pages/treasury/model/bars'
import * as catchUp from '../../../fixtures/catch-up'

const treasury = treasurySchema.parse(catchUp.treasury)

describe('treasury bars', () => {
  it('splits the balance into available and the two reserves', () => {
    const { segments, short } = balanceBar({ ...treasury, balance: 10000, reserves: { vat: 2000, irpf: 3000 }, available: 5000 })
    expect(segments.map(({ key, width, share }) => [key, width, share])).toEqual([['available', 0.5, 0.5], ['vat', 0.2, 0.2], ['irpf', 0.3, 0.3]])
    expect(short).toBe(0)
  })

  it('fills the bar with reserves when they’re more than the balance, and says by how much', () => {
    const { segments, short } = balanceBar({ ...treasury, balance: 4000, reserves: { vat: 2000, irpf: 3000 }, available: -1000 })
    expect(segments.map(({ key, width }) => [key, width])).toEqual([['available', 0], ['vat', 0.4], ['irpf', 0.6]])
    expect(segments[1]!.share).toBe(0.5)
    expect(short).toBe(1000)
  })

  it('splits what was earned into kept, IRPF and Autónomo', () => {
    const segments = earnedBar({ ...treasury.year, earned: 10000, irpfWithheld: 1500, irpfSetAside: 1500, irpfDeductions: 500, autonomo: 1000 })
    expect(segments.map(({ key, amount, share }) => [key, amount, share])).toEqual([['kept', 6500, 0.65], ['irpf', 2500, 0.25], ['autonomo', 1000, 0.1]])
  })

  it('shows the VAT collected as paid and still in the reserve, the rest (deducted) as track', () => {
    const year = { ...treasury.year, vatCollected: 8000, vatPaid: 3000 }
    expect(vatBar({ ...treasury, reserves: { vat: 4000, irpf: 0 }, year }).map(({ key, amount, width }) => [key, amount, width])).toEqual([['paid', 3000, 0.375], ['reserve', 4000, 0.5]])
    expect(vatBar({ ...treasury, reserves: { vat: 9000, irpf: 0 }, year })[1]!.amount).toBe(5000)
  })

  it('treats negative parts as nothing and an empty total as an empty bar', () => {
    expect(stack(100, [{ key: 'kept', amount: -20 }, { key: 'irpf', amount: 50 }]).map((segment) => segment.width)).toEqual([0, 0.5])
    expect(stack(0, [{ key: 'kept', amount: 0 }]).map((segment) => [segment.width, segment.share])).toEqual([[0, 0]])
  })

  it('lays the year out Jan–Dec, the months to come empty', () => {
    const columns = monthColumns(2026, [{ month: '2026-02', earned: 3000, irpf: 900, autonomo: 330.75 }])
    expect(columns.map((column) => column.label)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
    expect(columns[1]!.data).toEqual({ earned: 3000, kept: 1769.25, irpf: 900, autonomo: 330.75 })
    expect(columns[0]!.data).toBeNull()
    expect([percent(0.6049), percent(0.004), percent(0)]).toEqual(['60%', '<1%', '0%'])
  })
})
