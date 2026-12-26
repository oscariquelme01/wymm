import { describe, expect, it } from 'vitest'
import { monthlyBars, niceAxisTop, yearlyBars } from '@pages/home/model/cash-flow'

const point = (date: string, income: number, spending: number) => ({ date, income, spending, net: income - spending })

describe('monthlyBars', () => {
  const bars = monthlyBars({ mode: 'month', year: 2026, month: 12 }, [point('2025-12-01', 120, 1440), point('2026-12-01', 15000, 1638.52)])

  it('has 13 months ending at the period, gaps at zero', () => {
    expect(bars.map((bar) => bar.key)).toEqual([
      '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06',
      '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ])
    expect(bars[0]).toMatchObject({ income: 120, spending: 1440 })
    expect(bars[1]).toMatchObject({ income: 0, spending: 0, net: 0 })
    expect(bars[12]).toMatchObject({ income: 15000, spending: 1638.52 })
  })

  it('labels bars, adding the year outside the period’s year', () => {
    expect(bars[0]).toMatchObject({ label: 'Dec', initial: 'D', name: 'Dec 2025' })
    expect(bars[12]).toMatchObject({ label: 'Dec', name: 'Dec' })
  })
})

describe('yearlyBars', () => {
  it('runs from the first year with data to the period', () => {
    const bars = yearlyBars({ mode: 'year', year: 2026 }, [point('2024-01-01', 10, 5), point('2026-01-01', 61640, 48838.52)])
    expect(bars.map((bar) => bar.name)).toEqual(['2024', '2025', '2026'])
    expect(bars[1]).toMatchObject({ income: 0, spending: 0 })
  })

  it('leaves out years after the period, and shows the period without data', () => {
    expect(yearlyBars({ mode: 'year', year: 2025 }, [point('2026-01-01', 1, 1)]).map((bar) => bar.name)).toEqual(['2025'])
  })
})

describe('niceAxisTop', () => {
  it('rounds up to three nice steps', () => {
    expect(niceAxisTop(15000)).toBe(15000)
    expect(niceAxisTop(61640)).toBe(75000)
    expect(niceAxisTop(10040)).toBe(15000)
    expect(niceAxisTop(250)).toBe(300)
  })

  it('has a scale without data', () => {
    expect(niceAxisTop(0)).toBe(300)
  })
})
