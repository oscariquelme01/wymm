import { describe, expect, it } from 'vitest'
import { mockAdjust, mockEntries, mockFileTax, mockMonths, mockTaxOf, mockTreasury, mockUnfileTax } from '@entities/treasury/api/treasury-state.mock'

describe('treasury mock', () => {
  it('files an invoice, a tax payment and a business expense, and takes them back', () => {
    const start = mockTreasury()
    mockFileTax({ id: 'x-invoice', date: '2026-12-22', amount: 3180, label: 'Invoice' }, { invoice: { vat: 630, irpfWithheld: 450, irpfSetAside: 450 }, taxPayment: null, business: null })
    mockFileTax({ id: 'x-aeat', date: '2026-12-23', amount: -1260, label: 'AEAT' }, { invoice: null, taxPayment: 'vat', business: null })
    mockFileTax({ id: 'x-hetzner', date: '2026-12-24', amount: -42, label: 'Hetzner' }, { invoice: null, taxPayment: null, business: { includesVat: true, deductible: true } })

    const after = mockTreasury()
    expect(after.reserves.vat).toBeCloseTo(start.reserves.vat + 630 - 1260 - 7.29, 2)
    expect(after.reserves.irpf).toBeCloseTo(start.reserves.irpf + 450 - 10.41, 2)
    expect(after.available).toBeCloseTo(after.balance! - after.reserves.vat - after.reserves.irpf, 2)
    expect(mockTaxOf('x-hetzner')).toEqual({ invoice: null, taxPayment: null, business: { includesVat: true, deductible: true } })
    expect(mockTaxOf('x-invoice')?.invoice).toEqual({ vat: 630, irpfWithheld: 450, irpfSetAside: 450 })
    expect(mockEntries(3, null).items.map((entry) => [entry.label, entry.type, entry.amount])).toEqual([
      ['Hetzner', 'irpf_deduction', -10.41], ['Hetzner', 'vat_deductible', -7.29], ['AEAT', 'vat_paid', -1260],
    ])

    for (const id of ['x-invoice', 'x-aeat', 'x-hetzner']) mockUnfileTax(id)
    expect(mockTreasury().reserves).toEqual(start.reserves)
  })

  it('pages the history newest first, without withheld IRPF', () => {
    const first = mockEntries(5, null)
    expect(first.items).toHaveLength(5)
    expect(first.hasMore).toBe(true)
    const second = mockEntries(5, first.items.at(-1)!.id)
    expect(second.items[0]!.date <= first.items.at(-1)!.date).toBe(true)
    expect([...first.items, ...second.items].some((entry) => entry.type === 'irpf_withheld')).toBe(false)
  })

  it('adjusts a reserve by hand, never by 0', () => {
    const before = mockTreasury().reserves.irpf
    expect(mockAdjust('irpf', -120.5, 'Gestoría').reserves.irpf).toBeCloseTo(before - 120.5, 2)
    expect(mockEntries(1, null).items[0]).toMatchObject({ type: 'adjustment', label: 'Gestoría', amount: -120.5 })
    expect(() => mockAdjust('vat', 0, null)).toThrow()
  })

  it('adds up each month from January to this one, matching the year', () => {
    const before = mockMonths().at(-1)!
    mockFileTax({ id: 'x-dec-invoice', date: '2026-12-22', amount: 3180, label: 'Invoice' }, { invoice: { vat: 630, irpfWithheld: 450, irpfSetAside: 450 }, taxPayment: null, business: null })
    mockFileTax({ id: 'x-dec-tgss', date: '2026-12-23', amount: -330.75, label: 'TGSS' }, { invoice: null, taxPayment: null, business: null }, true)
    mockFileTax({ id: 'x-dec-laptop', date: '2026-12-24', amount: -1210, label: 'Laptop' }, { invoice: null, taxPayment: null, business: { includesVat: true, deductible: true } })

    const months = mockMonths()
    expect(months.map((entry) => entry.month)).toEqual(Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`))
    const december = months.at(-1)!
    expect(december.earned).toBeCloseTo(before.earned + 3000, 2)
    expect(december.irpf).toBeCloseTo(before.irpf + 900 - 300, 2)
    expect(december.autonomo).toBeCloseTo(before.autonomo + 330.75, 2)
    const { year } = mockTreasury()
    const sum = (key: 'earned' | 'irpf' | 'autonomo') => months.reduce((total, entry) => total + entry[key], 0)
    expect(sum('earned')).toBeCloseTo(year.earned, 2)
    expect(sum('irpf')).toBeCloseTo(year.irpfWithheld + year.irpfSetAside - year.irpfDeductions, 2)
    expect(sum('autonomo')).toBeCloseTo(year.autonomo, 2)
    for (const id of ['x-dec-invoice', 'x-dec-tgss', 'x-dec-laptop']) mockUnfileTax(id)
  })
})
