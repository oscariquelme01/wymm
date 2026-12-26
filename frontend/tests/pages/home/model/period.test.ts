import { describe, expect, it } from 'vitest'
import { addMonths, parsePeriodKey, periodKey, periodName, periodRange, recentMonths, switchMode } from '@pages/home/model/period'

const today = new Date(2026, 11, 15)

describe('periodRange', () => {
  it('covers the whole month, leap years included', () => {
    expect(periodRange({ mode: 'month', year: 2026, month: 12 })).toEqual({ startDate: '2026-12-01', endDate: '2026-12-31' })
    expect(periodRange({ mode: 'month', year: 2028, month: 2 })).toEqual({ startDate: '2028-02-01', endDate: '2028-02-29' })
  })

  it('covers the whole year', () => {
    expect(periodRange({ mode: 'year', year: 2026 })).toEqual({ startDate: '2026-01-01', endDate: '2026-12-31' })
  })
})

describe('periodName', () => {
  it('names months of this year by name only, others with the year', () => {
    expect(periodName({ mode: 'month', year: 2026, month: 12 }, today)).toBe('December')
    expect(periodName({ mode: 'month', year: 2025, month: 12 }, today)).toBe('December 2025')
    expect(periodName({ mode: 'year', year: 2026 }, today)).toBe('2026')
  })
})

describe('switchMode', () => {
  it('keeps the year, and goes to this month or December when back to months', () => {
    expect(switchMode({ mode: 'month', year: 2025, month: 4 }, 'year', today)).toEqual({ mode: 'year', year: 2025 })
    expect(switchMode({ mode: 'year', year: 2026 }, 'month', today)).toEqual({ mode: 'month', year: 2026, month: 12 })
    expect(switchMode({ mode: 'year', year: 2024 }, 'month', new Date(2026, 4, 1))).toEqual({ mode: 'month', year: 2024, month: 12 })
  })
})

describe('months', () => {
  it('crosses year boundaries', () => {
    expect(addMonths({ mode: 'month', year: 2026, month: 1 }, -1)).toEqual({ mode: 'month', year: 2025, month: 12 })
  })

  it('lists this month and the 12 before it, newest first', () => {
    const months = recentMonths(today)
    expect(months).toHaveLength(13)
    expect(periodKey(months[0]!)).toBe('2026-12')
    expect(periodKey(months[12]!)).toBe('2025-12')
  })

  it('round-trips keys', () => {
    expect(parsePeriodKey('2026-03')).toEqual({ mode: 'month', year: 2026, month: 3 })
    expect(parsePeriodKey('2026')).toEqual({ mode: 'year', year: 2026 })
  })
})
