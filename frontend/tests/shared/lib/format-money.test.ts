import { describe, expect, it } from 'vitest'
import { formatMoney, formatMoneyCompact, formatMoneyWhole } from '@shared/lib/format-money'

describe('formatMoney', () => {
  it('formats euros with cents and a real minus sign', () => {
    expect(formatMoney(17289.6)).toBe('€17,289.60')
    expect(formatMoney(-42.1)).toBe('−€42.10')
    expect(formatMoney(0)).toBe('€0.00')
  })

  it('adds a plus to money in when signed', () => {
    expect(formatMoney(66.16, { signed: true })).toBe('+€66.16')
    expect(formatMoney(-126, { signed: true })).toBe('−€126.00')
  })
})

describe('formatMoneyWhole', () => {
  it('rounds to the euro', () => {
    expect(formatMoneyWhole(1234.5)).toBe('€1,235')
    expect(formatMoneyWhole(-0.4)).toBe('€0')
  })
})

describe('formatMoneyCompact', () => {
  it('shortens thousands for chart axes', () => {
    expect(formatMoneyCompact(0)).toBe('€0')
    expect(formatMoneyCompact(500)).toBe('€500')
    expect(formatMoneyCompact(5000)).toBe('€5k')
    expect(formatMoneyCompact(1500)).toBe('€1.5k')
  })
})
