import { describe, expect, it } from 'vitest'
import { categorySchema } from '@pages/home/model/category.schema'
import { summarySchema } from '@pages/home/model/analytics.schema'
import { donutSegments, spendingByRoot } from '@pages/home/model/spending-by-category'
import * as fixtures from '../../../fixtures/api'

const summary = summarySchema.parse(fixtures.summary)
const categories = fixtures.categories.map((category) => categorySchema.parse(category))

describe('spendingByRoot', () => {
  it('lists root expense categories with spending, subcategories rolled up, largest first', () => {
    expect(spendingByRoot(summary, categories).map(({ name, amount }) => ({ name, amount }))).toEqual([
      { name: 'Food & Dining', amount: 514.11 },
      { name: 'Transportation', amount: 72.28 },
    ])
  })

  it('gives each root its own colour', () => {
    const [food, transport] = spendingByRoot(summary, categories)
    expect(food!.color).toBe('var(--color-chart-1)')
    expect(transport!.color).toBe('var(--color-chart-6)')
  })
})

describe('donutSegments', () => {
  const item = (amount: number) => ({ categoryId: String(amount), name: '', amount, color: '' })

  it('starts at 12 o’clock and leaves a gap between segments', () => {
    const [first, second] = donutSegments([item(75), item(25)])
    expect(first!.offset).toBe(25)
    expect(first!.length).toBeCloseTo(0.75 * 98.6)
    expect(second!.offset).toBeCloseTo(25 - (0.75 * 98.6 + 0.7))
    expect(first!.length + second!.length + 2 * 0.7).toBeCloseTo(100)
  })

  it('draws a single category as a full ring', () => {
    expect(donutSegments([item(10)])[0]!.length).toBe(100)
  })
})
