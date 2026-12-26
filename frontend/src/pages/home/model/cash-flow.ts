import type { TimeseriesPoint } from './analytics.schema'
import { addMonths, shortMonthName, type MonthPeriod, type YearPeriod } from './period'

export type CashFlowBar = {
  key: string
  /** Under the bar: `Dec`, `2026`. */
  label: string
  /** Under the bar on phones: `D`. */
  initial: string
  /** In the legend: `Dec`, `Dec 2025` (outside the period's year), `2026`. */
  name: string
  income: number
  spending: number
  net: number
}

const empty = { income: 0, spending: 0, net: 0 }

/** 13 months ending at `period` (so the same month a year ago comes first); gaps are zero. */
export function monthlyBars(period: MonthPeriod, points: readonly TimeseriesPoint[]): CashFlowBar[] {
  const byMonth = new Map(points.map((point) => [point.date.slice(0, 7), point]))
  return Array.from({ length: 13 }, (_, index) => {
    const month = addMonths(period, index - 12)
    const key = `${month.year}-${String(month.month).padStart(2, '0')}`
    const label = shortMonthName(month.month)
    const { income, spending, net } = byMonth.get(key) ?? empty
    return {
      key,
      label,
      initial: label.charAt(0),
      name: month.year === period.year ? label : `${label} ${month.year}`,
      income,
      spending,
      net,
    }
  })
}

/** Every year from the first with data to `period`; gaps are zero. */
export function yearlyBars(period: YearPeriod, points: readonly TimeseriesPoint[]): CashFlowBar[] {
  const byYear = new Map(points.map((point) => [Number(point.date.slice(0, 4)), point]))
  const years = [...byYear.keys()].filter((year) => year <= period.year)
  const first = Math.min(period.year, ...years)
  return Array.from({ length: period.year - first + 1 }, (_, index) => {
    const year = first + index
    const { income, spending, net } = byYear.get(year) ?? empty
    const label = String(year)
    return { key: label, label, initial: label, name: label, income, spending, net }
  })
}

/**
 * The top of the chart's axis: the smallest "nice" value (1, 2, 2.5 or 5 × 10ⁿ per tick) that
 * fits `max` in `ticks` steps. €15,000 → €15k (5k steps); €61,640 → €75k (25k steps).
 */
export function niceAxisTop(max: number, ticks = 3): number {
  if (!(max > 0)) return ticks * 100
  const rawStep = max / ticks
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rawStep) ?? 10 * magnitude
  return step * ticks
}
