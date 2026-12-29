import { describe, expect, it } from 'vitest'
import {
  activityQuery, amountLabel, defaultFilters, filtersFromSearch, filtersToSearch, isDefault, matchingPreset, parseAmount,
  presetRange, rangeLabel, searchPlaceholder,
} from '@pages/activity/model/filters'

const today = new Date(2026, 11, 28)
const january = new Date(2027, 0, 10)

describe('date ranges', () => {
  it('turns presets into ranges, across year ends', () => {
    expect(presetRange('this-month', today)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(presetRange('last-month', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(presetRange('this-year', today)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(presetRange('last-month', january)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(matchingPreset({ from: '2026-11-01', to: '2026-11-30' }, today)).toBe('last-month')
    expect(matchingPreset({ from: '2026-11-02', to: '2026-11-30' }, today)).toBeNull()
  })

  it('labels months, years and anything else', () => {
    expect(rangeLabel({ from: '2026-12-01', to: '2026-12-31' }, today)).toBe('December')
    expect(rangeLabel({ from: '2026-11-01', to: '2026-11-30' }, today)).toBe('November')
    expect(rangeLabel({ from: '2026-12-01', to: '2026-12-31' }, january)).toBe('December 2026')
    expect(rangeLabel({ from: '2026-01-01', to: '2026-12-31' }, today)).toBe('2026')
    expect(rangeLabel({ from: '2026-12-03', to: '2026-12-18' }, today)).toBe('3 Dec – 18 Dec')
    expect(rangeLabel({ from: '2026-12-01', to: '2026-12-30' }, today)).toBe('1 Dec – 30 Dec')
  })

  it('names the range in the search for presets only', () => {
    expect(searchPlaceholder(defaultFilters(today), today)).toBe('Search December')
    expect(searchPlaceholder({ ...defaultFilters(today), ...presetRange('this-year', today) }, today)).toBe('Search 2026')
    expect(searchPlaceholder({ ...defaultFilters(today), from: '2026-12-03', to: '2026-12-18' }, today)).toBe('Search')
  })
})

describe('amounts', () => {
  it('parses optional amounts with comma or dot decimals', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount(' 20 ')).toBe(20)
    expect(parseAmount('19,99')).toBe(19.99)
    expect(parseAmount('1,234.50')).toBe(1234.5)
    expect(parseAmount('€ 5')).toBe(5)
    expect(parseAmount('-5')).toBeNaN()
    expect(parseAmount('abc')).toBeNaN()
  })

  it('labels the limits', () => {
    expect(amountLabel(20, 100)).toBe('€20–€100')
    expect(amountLabel(20, null)).toBe('≥ €20')
    expect(amountLabel(null, 100)).toBe('≤ €100')
    expect(amountLabel(null, 19.5)).toBe('≤ €19.50')
    expect(amountLabel(null, null)).toBeNull()
  })
})

describe('the URL', () => {
  const read = (query: string) => filtersFromSearch(new URLSearchParams(query), today)

  it('leaves the defaults out', () => {
    expect(filtersToSearch(defaultFilters(today), today).toString()).toBe('')
    expect(read('')).toEqual(defaultFilters(today))
    expect(isDefault(read(''), today)).toBe(true)
  })

  it('round-trips every filter', () => {
    const filters = { from: '2026-12-03', to: '2026-12-18', type: 'out' as const, min: 20, max: 100.5, q: 'café', unreviewed: true }
    const search = filtersToSearch(filters, today)
    expect(search.toString()).toBe('from=2026-12-03&to=2026-12-18&type=out&min=20&max=100.5&q=caf%C3%A9&unreviewed=1')
    expect(filtersFromSearch(search, today)).toEqual(filters)
    expect(isDefault(filters, today)).toBe(false)
  })

  it('ignores what it can’t read', () => {
    expect(read('from=2026-12-18&to=2026-12-03')).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
    expect(read('from=2026-02-30&to=2026-03-01')).toMatchObject({ from: '2026-12-01' })
    expect(read('type=both&min=abc&unreviewed=yes')).toMatchObject({ type: 'all', min: null, unreviewed: false })
    expect(read('min=100&max=20')).toMatchObject({ min: null, max: null })
  })

  it('asks the API for everything but the search', () => {
    expect(activityQuery(defaultFilters(today))).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(activityQuery({ ...defaultFilters(today), type: 'in', min: 5, max: null, q: 'x', unreviewed: true }))
      .toEqual({ from: '2026-12-01', to: '2026-12-31', type: 'in', minAmount: 5, unreviewed: true })
  })
})
