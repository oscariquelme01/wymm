import { describe, expect, it } from 'vitest'
import { categoryListSchema } from '@entities/category'
import { selectableFor } from '@pages/catch-up/model/category-options'
import * as fixtures from '../../../fixtures/api'

const categories = categoryListSchema.parse(fixtures.categories)
const names = (inflow: boolean) => categories.filter(selectableFor(inflow)).map((category) => category.name)

describe('selectableFor', () => {
  it('keeps Income out of money out, and allows everything for money in', () => {
    expect(names(false)).not.toContain('Income')
    expect(names(false)).toContain('Transfers')
    expect(names(true)).toHaveLength(categories.length)
  })
})
