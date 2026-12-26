// Mock data behind the analytics mocks: the design's last 13 months, ending this month, so the
// mock follows the calendar. Older months have no data. Amounts are positive euros.

const income = [120, 2800, 5280, 10000, 3680, 5640, 2320, 6160, 2080, 3680, 3240, 1760, 15000]
const spending = [1440, 2840, 2640, 5080, 10040, 3680, 3760, 6920, 2600, 5280, 2800, 1560, 1638.52]

/** This month's spending by root (the design's December). */
const thisMonthByRoot: Record<string, number> = {
  food_dining: 514.11,
  government_legal: 330.75,
  utilities: 284.76,
  shopping: 214.13,
  entertainment: 162.49,
  transportation: 72.28,
  health_fitness: 60,
}

/** Other months split their spending like the design's year. */
const yearWeights: Record<string, number> = {
  food_dining: 11842.3,
  government_legal: 9915.6,
  shopping: 8926.17,
  utilities: 7310.45,
  entertainment: 4780,
  transportation: 4164,
  health_fitness: 1900,
}


export type LedgerMonth = {
  /** `YYYY-MM` */
  month: string
  income: number
  spending: number
  /** Spending by root `systemKey`. */
  byRoot: Record<string, number>
}

const round = (value: number) => Math.round(value * 100) / 100

function split(total: number, weights: Record<string, number>): Record<string, number> {
  const entries = Object.entries(weights)
  const sum = entries.reduce((acc, [, weight]) => acc + weight, 0)
  const parts: Record<string, number> = {}
  let left = total
  entries.forEach(([key, weight], index) => {
    const part = index === entries.length - 1 ? round(left) : round((total * weight) / sum)
    parts[key] = part
    left -= part
  })
  return parts
}

/** Oldest first; the last is the current month. */
export function ledgerMock(today = new Date()): LedgerMonth[] {
  return income.map((monthIncome, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - (income.length - 1 - index), 1)
    const monthSpending = spending[index] ?? 0
    const isThisMonth = index === income.length - 1
    return {
      month: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      income: monthIncome,
      spending: monthSpending,
      byRoot: isThisMonth ? { ...thisMonthByRoot } : split(monthSpending, yearWeights),
    }
  })
}

/** The months within the inclusive `YYYY-MM-DD` bounds. */
export function ledgerMonthsBetween(months: LedgerMonth[], startDate?: string, endDate?: string): LedgerMonth[] {
  return months.filter(({ month }) => (!startDate || month >= startDate.slice(0, 7)) && (!endDate || month <= endDate.slice(0, 7)))
}
