import {
  availableOf,
  businessRelief,
  checkTaxDetails,
  detailsFrom,
  entriesFor,
  invoiceTax,
  mergeTaxDetails,
  NO_TAX,
  parseTaxDetailsInput,
  reservesOf,
} from './tax'

describe('invoiceTax', () => {
  it('€3,180 received: base €3,000, VAT €630, €450 withheld, €450 set aside', () => {
    expect(invoiceTax(3180)).toEqual({
      vat: 630,
      irpfWithheld: 450,
      irpfSetAside: 450,
    })
    // earned = received − VAT + withheld = base; keep = received − VAT − set aside
    expect(3180 - 630 + 450).toBe(3000)
    expect(3180 - 630 - 450).toBe(2100)
  })

  it('VAT and set aside may be overridden; withheld is always computed', () => {
    expect(invoiceTax(3180, { vat: 0, irpfSetAside: 600 })).toEqual({
      vat: 0,
      irpfWithheld: 450,
      irpfSetAside: 600,
    })
  })

  it('rounds to cents', () => {
    expect(invoiceTax(100)).toEqual({
      vat: 19.81,
      irpfWithheld: 14.15,
      irpfSetAside: 14.15,
    })
  })
})

describe('businessRelief', () => {
  it('€42 with both flags: VAT €7.29, IRPF €10.41; each flag on its own', () => {
    expect(
      businessRelief(-42, { includesVat: true, deductible: true })
    ).toEqual({ vat: 7.29, irpf: 10.41 })
    expect(
      businessRelief(-42, { includesVat: true, deductible: false })
    ).toEqual({ vat: 7.29, irpf: 0 })
    expect(
      businessRelief(-42, { includesVat: false, deductible: true })
    ).toEqual({ vat: 0, irpf: 12.6 })
  })
})

describe('entries and details', () => {
  const invoice = { ...NO_TAX, invoice: invoiceTax(3180) }

  it('an invoice: VAT collected, IRPF withheld and set aside, positive', () => {
    expect(entriesFor(3180, invoice)).toEqual([
      { type: 'vat_collected', tax: 'vat', amount: 630 },
      { type: 'irpf_withheld', tax: 'irpf', amount: 450 },
      { type: 'irpf_set_aside', tax: 'irpf', amount: 450 },
    ])
  })

  it('a tax payment and business relief are negative; zeros are left out', () => {
    expect(entriesFor(-1200, { ...NO_TAX, taxPayment: 'vat' })).toEqual([
      { type: 'vat_paid', tax: 'vat', amount: -1200 },
    ])
    expect(
      entriesFor(-42, {
        ...NO_TAX,
        business: { includesVat: false, deductible: true },
      })
    ).toEqual([{ type: 'irpf_deduction', tax: 'irpf', amount: -12.6 }])
  })

  it('details come back from the entries', () => {
    const business = {
      ...NO_TAX,
      business: { includesVat: true, deductible: true },
    }
    expect(detailsFrom(entriesFor(3180, invoice))).toEqual(invoice)
    expect(detailsFrom(entriesFor(-42, business))).toEqual(business)
    expect(
      detailsFrom(entriesFor(-1200, { ...NO_TAX, taxPayment: 'irpf' }))
    ).toEqual({ ...NO_TAX, taxPayment: 'irpf' })
    expect(detailsFrom([])).toBeNull()
  })

  it('reserves leave IRPF withheld out: the client paid it', () => {
    const entries = [
      ...entriesFor(3180, invoice).map((e) => ({ ...e })),
      { type: 'vat_paid' as const, tax: 'vat' as const, amount: -100 },
      { type: 'adjustment' as const, tax: 'irpf' as const, amount: 50 },
    ]
    expect(reservesOf(entries)).toEqual({ vat: 530, irpf: 500 })
    expect(availableOf(5000, { vat: 530, irpf: 500 })).toBe(3970)
  })
})

describe('mergeTaxDetails', () => {
  it('present parts replace, null clears, absent parts stay; withheld is recomputed', () => {
    const current = {
      ...NO_TAX,
      business: { includesVat: true, deductible: false },
    }
    expect(mergeTaxDetails(-42, current, {})).toEqual(current)
    expect(mergeTaxDetails(-42, current, { business: null })).toEqual(NO_TAX)
    expect(
      mergeTaxDetails(3180, null, { invoice: { vat: 630, irpfSetAside: 0 } })
    ).toEqual({
      ...NO_TAX,
      invoice: { vat: 630, irpfWithheld: 450, irpfSetAside: 0 },
    })
  })
})

describe('checkTaxDetails', () => {
  const invoice = { ...NO_TAX, invoice: invoiceTax(100) }
  const payment = { ...NO_TAX, taxPayment: 'vat' as const }
  const business = {
    ...NO_TAX,
    business: { includesVat: true, deductible: true },
  }
  it('invoices into Treasury, payments out of it, business expenses out of anywhere', () => {
    expect(checkTaxDetails(invoice, { amount: 100, onTreasury: true })).toBe(
      null
    )
    expect(
      checkTaxDetails(invoice, { amount: 100, onTreasury: false })
    ).toEqual(expect.any(String))
    expect(
      checkTaxDetails(invoice, { amount: -100, onTreasury: true })
    ).toEqual(expect.any(String))
    expect(checkTaxDetails(payment, { amount: -100, onTreasury: true })).toBe(
      null
    )
    expect(
      checkTaxDetails(payment, { amount: -100, onTreasury: false })
    ).toEqual(expect.any(String))
    expect(checkTaxDetails(business, { amount: -42, onTreasury: false })).toBe(
      null
    )
    expect(
      checkTaxDetails(business, { amount: 42, onTreasury: false })
    ).toEqual(expect.any(String))
    expect(
      checkTaxDetails(
        { ...business, taxPayment: 'vat' },
        { amount: -42, onTreasury: true }
      )
    ).toEqual(expect.any(String))
  })
})

describe('parseTaxDetailsInput', () => {
  it('keeps absent parts absent and ignores the client withheld value', () => {
    expect(parseTaxDetailsInput({})).toEqual({ details: {} })
    expect(
      parseTaxDetailsInput({
        invoice: { vat: 630, irpfWithheld: 999, irpfSetAside: 450 },
        taxPayment: null,
        business: { includesVat: true, deductible: false },
      })
    ).toEqual({
      details: {
        invoice: { vat: 630, irpfSetAside: 450 },
        taxPayment: null,
        business: { includesVat: true, deductible: false },
      },
    })
  })

  it('rejects bad shapes', () => {
    for (const body of [
      { invoice: {} },
      { invoice: { vat: -1, irpfSetAside: 0 } },
      { invoice: { vat: '1', irpfSetAside: 0 } },
      { taxPayment: 'iva' },
      { business: { includesVat: true } },
      { business: true },
    ]) {
      expect(parseTaxDetailsInput(body)).toHaveProperty('error')
    }
  })
})
