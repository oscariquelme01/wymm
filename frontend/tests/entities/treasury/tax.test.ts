import { describe, expect, it } from 'vitest'
import { businessRelief, invoiceBreakdown, reservesOf } from '@entities/treasury'

describe('invoiceBreakdown', () => {
  it('splits an invoice into what was earned, the VAT that isn’t yours, the IRPF and what you keep', () => {
    expect(invoiceBreakdown(3180)).toEqual({ earned: 3000, vat: 630, irpfWithheld: 450, irpfSetAside: 450, irpf: 900, keep: 2100 })
  })

  it('takes VAT and the IRPF to set aside as typed; withheld stays computed', () => {
    expect(invoiceBreakdown(3180, undefined, { vat: 600, irpfSetAside: 500 })).toEqual({ earned: 3030, vat: 600, irpfWithheld: 450, irpfSetAside: 500, irpf: 950, keep: 2080 })
  })
})

describe('businessRelief', () => {
  it('gives back the VAT inside and the IRPF on the rest, independently', () => {
    expect(businessRelief(-42, { includesVat: true, deductible: true })).toEqual({ vat: 7.29, irpf: 10.41 })
    expect(businessRelief(-42, { includesVat: false, deductible: true })).toEqual({ vat: 0, irpf: 12.6 })
    expect(businessRelief(-42, { includesVat: true, deductible: false })).toEqual({ vat: 7.29, irpf: 0 })
  })
})

describe('reservesOf', () => {
  it('adds up the movements per reserve, leaving out IRPF the client withheld', () => {
    expect(reservesOf([
      { tax: 'vat', type: 'vat_collected', amount: 630 },
      { tax: 'irpf', type: 'irpf_withheld', amount: 450 },
      { tax: 'irpf', type: 'irpf_set_aside', amount: 450 },
      { tax: 'vat', type: 'vat_paid', amount: -500 },
      { tax: 'vat', type: 'vat_deductible', amount: -7.29 },
      { tax: 'irpf', type: 'irpf_deduction', amount: -10.41 },
      { tax: 'irpf', type: 'adjustment', amount: 80 },
    ])).toEqual({ vat: 122.71, irpf: 519.59 })
  })
})
