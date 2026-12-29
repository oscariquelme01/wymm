import { describe, expect, it } from 'vitest'
import { categoryListSchema } from '@entities/category'
import { summarySchema } from '@entities/summary'
import { categoryRows, thisMonth } from '@pages/categories/model/rows'
import * as fixtures from '../../../fixtures/api'

const categories = categoryListSchema.parse(fixtures.categories)
const summary = summarySchema.parse(fixtures.summary)

describe('categoryRows', () => {
  it('lists each root then its children, with their money', () => {
    const rows = categoryRows(categories, summary)
    expect(rows.slice(0, 2).map((row) => [row.category.name, row.depth, row.amount, row.action])).toEqual([
      ['Food & Dining', 0, 514.11, 'add-child'],
      ['Groceries', 1, 200, 'edit'],
    ])
    const byName = (name: string) => rows.find((row) => row.category.name === name)!
    expect(byName('Income')).toMatchObject({ amount: 15000 })
    expect(byName('Transfers')).toMatchObject({ amount: null })
    expect(byName('Housing').amount).toBe(0)
    expect(byName('Fines').amount).toBe(0)
  })

  it('has no amounts until the summary comes', () => {
    expect(categoryRows(categories, null).every((row) => row.amount === null)).toBe(true)
  })
})

describe('thisMonth', () => {
  it('covers the month, leap years included', () => {
    expect(thisMonth(new Date(2026, 11, 28))).toEqual({ startDate: '2026-12-01', endDate: '2026-12-31', name: 'December' })
    expect(thisMonth(new Date(2028, 1, 3))).toMatchObject({ endDate: '2028-02-29', name: 'February' })
  })
})
