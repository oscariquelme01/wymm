import { describe, expect, it } from 'vitest'
import { displayName, groupByDay, rowLink, searchActivity } from '@pages/activity/model/activity'
import { activityListSchema } from '@pages/activity/model/activity.schema'
import * as fixtures from '../../../fixtures/activity'

const items = activityListSchema.parse({ items: fixtures.decemberActivity }).items
const ids = (list: readonly { id: string }[]) => list.map((item) => item.id)
const item = (id: string) => items.find((entry) => entry.id === id)!

describe('displayName', () => {
  it('is the item’s name, a group’s main transaction’s, or none (the bank text shows)', () => {
    expect(displayName(item('t-coffee'))).toBe('Café Central')
    expect(displayName(item('g-nap'))).toBe('NAP Neapolita')
    expect(displayName(item('g-salary'))).toBe('Transfer to Needs')
    expect(displayName(item('t-hetzner'))).toBeNull()
  })
})

describe('searchActivity', () => {
  it('searches names and bank text, members included, ignoring case and accents', () => {
    expect(ids(searchActivity(items, 'CAFE'))).toEqual(['t-coffee'])
    expect(ids(searchActivity(items, 'sanz'))).toEqual(['g-nap'])
    expect(ids(searchActivity(items, 'fra 2026'))).toEqual(['t-invoice'])
    expect(searchActivity(items, '  ')).toHaveLength(items.length)
  })
})

describe('groupByDay', () => {
  it('groups consecutive items by date, keeping the order', () => {
    const twoOnTheSixth = [...items.slice(0, 3), { ...item('t-invoice'), id: 'x', date: '2026-12-06' }]
    expect(groupByDay(twoOnTheSixth).map((day) => [day.date, ids(day.items)])).toEqual([
      ['2026-12-20', ['t-coffee']],
      ['2026-12-15', ['t-hetzner']],
      ['2026-12-06', ['g-nap', 'x']],
    ])
  })
})

describe('rowLink', () => {
  it('sends unreviewed rows to Catch up and the rest to their details', () => {
    expect(rowLink(item('t-hetzner'))).toBe('/catch-up?item=t-hetzner')
    expect(rowLink(item('g-nap'))).toBe('/activity/g-nap')
  })
})
