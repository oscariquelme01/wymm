// The period Home shows: a calendar month or a calendar year, in local time.

export type PeriodMode = 'month' | 'year'
export type MonthPeriod = { mode: 'month'; year: number; month: number }
export type YearPeriod = { mode: 'year'; year: number }
export type Period = MonthPeriod | YearPeriod

const pad = (value: number) => String(value).padStart(2, '0')
const monthNames = (format: 'long' | 'short') =>
  Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('en-US', { month: format }).format(new Date(2000, index, 1)))
const longMonths = monthNames('long')
const shortMonths = monthNames('short')

/** `1` (January) … `12`. */
export const longMonthName = (month: number) => longMonths[month - 1] ?? ''
export const shortMonthName = (month: number) => shortMonths[month - 1] ?? ''

export function currentPeriod(mode: PeriodMode, today = new Date()): Period {
  return mode === 'month'
    ? { mode, year: today.getFullYear(), month: today.getMonth() + 1 }
    : { mode, year: today.getFullYear() }
}

/** The same point in time seen as the other mode: a month's year, or a year's last month so far. */
export function switchMode(period: Period, mode: PeriodMode, today = new Date()): Period {
  if (mode === period.mode) return period
  if (mode === 'year') return { mode, year: period.year }
  const isThisYear = period.year === today.getFullYear()
  return { mode, year: period.year, month: isThisYear ? today.getMonth() + 1 : 12 }
}

export function addMonths(period: MonthPeriod, count: number): MonthPeriod {
  const date = new Date(period.year, period.month - 1 + count, 1)
  return { mode: 'month', year: date.getFullYear(), month: date.getMonth() + 1 }
}

/** Inclusive `YYYY-MM-DD` bounds. */
export function periodRange(period: Period): { startDate: string; endDate: string } {
  if (period.mode === 'year') return { startDate: `${period.year}-01-01`, endDate: `${period.year}-12-31` }
  const lastDay = new Date(period.year, period.month, 0).getDate()
  return {
    startDate: `${period.year}-${pad(period.month)}-01`,
    endDate: `${period.year}-${pad(period.month)}-${pad(lastDay)}`,
  }
}

/** `2026-12` or `2026`: a stable key for menus and comparisons. */
export function periodKey(period: Period): string {
  return period.mode === 'year' ? String(period.year) : `${period.year}-${pad(period.month)}`
}

export function parsePeriodKey(key: string): Period {
  const [year, month] = key.split('-').map(Number)
  return month ? { mode: 'month', year: year!, month } : { mode: 'year', year: year! }
}

/** `December`, or `December 2025` outside this year; `2026` for a year. */
export function periodName(period: Period, today = new Date()): string {
  if (period.mode === 'year') return String(period.year)
  const name = longMonthName(period.month)
  return period.year === today.getFullYear() ? name : `${name} ${period.year}`
}

/** The months to pick from: this month and the 12 before it, newest first. */
export function recentMonths(today = new Date(), count = 13): MonthPeriod[] {
  const thisMonth = currentPeriod('month', today) as MonthPeriod
  return Array.from({ length: count }, (_, index) => addMonths(thisMonth, -index))
}
