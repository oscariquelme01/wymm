import { collapseGroups, effectiveAnchor } from './transaction-group.entity'

describe('effectiveAnchor', () => {
  const day = (d: number) => new Date(`2026-11-0${d}T00:00:00Z`)
  const dinner = { id: 'dinner', amount: -126, date: day(7) }
  const bizum = { id: 'bizum', amount: 15, date: day(8) }
  const refund = { id: 'refund', amount: 126, date: day(9) }

  it('uses the chosen main transaction while it is a member', () => {
    expect(effectiveAnchor('bizum', [dinner, bizum])).toBe(bizum)
  })

  it('defaults to the largest absolute amount, money in or out', () => {
    expect(effectiveAnchor(null, [bizum, dinner])).toBe(dinner)
    expect(effectiveAnchor('gone', [bizum, dinner])).toBe(dinner)
  })

  it('breaks ties by the earliest date', () => {
    expect(effectiveAnchor(null, [refund, dinner])).toBe(dinner)
  })

  it('has no main transaction without members', () => {
    expect(effectiveAnchor(null, [])).toBeNull()
  })
})

describe('collapseGroups', () => {
  const row = (id: string, amount: number, date: string, group?: string) => ({
    id,
    amount,
    date,
    group: group ? { id: group, anchorTransactionId: null } : null,
  })

  it('one unit per ungrouped row and per group, with anchor, sorted members and sum', () => {
    const coffee = row('coffee', -3.5, '2026-11-10')
    const bizum = row('bizum', 15.1, '2026-11-08', 'g')
    const dinner = row('dinner', -126.2, '2026-11-07', 'g')
    expect(collapseGroups([coffee, bizum, dinner], (r) => r.group)).toEqual([
      { kind: 'transaction', row: coffee },
      {
        kind: 'group',
        id: 'g',
        anchor: dinner, // largest amount
        members: [dinner, bizum], // date ascending
        amount: -111.1, // exact to the cent
      },
    ])
  })
})
