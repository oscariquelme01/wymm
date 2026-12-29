import { describe, expect, it } from 'vitest'
import { categoryListSchema, categoryUnder, parentName, rootOf, treeOrder, visibleTreeRows } from '@entities/category'
import * as fixtures from '../../fixtures/api'

const categories = categoryListSchema.parse(fixtures.categories)
const byId = (id: string) => categories.find((category) => category.id === id)!

describe('category tree', () => {
  it('finds the root and the parent', () => {
    expect(rootOf(categories, byId('c-fines')).id).toBe('c-government_legal')
    expect(rootOf(categories, byId('c-income')).id).toBe('c-income')
    expect(parentName(categories, byId('c-lending'))).toBe('Transfers')
    expect(parentName(categories, byId('c-transfers'))).toBeNull()
  })

  it('captions children with their parent and Transfers with what it is for', () => {
    expect(categoryUnder(categories, byId('c-groceries'))).toBe('Food & Dining')
    expect(categoryUnder(categories, byId('c-transfers'))).toBe('Between your accounts')
    expect(categoryUnder(categories, byId('c-housing'))).toBe('')
  })

  it('orders each root followed by its children', () => {
    const names = treeOrder(categories).map((category) => category.name)
    expect(names.slice(0, 2)).toEqual(['Food & Dining', 'Groceries'])
    expect(names.indexOf('Fines')).toBe(names.indexOf('Government & Legal') + 1)
    expect(names.slice(-3)).toEqual(['Transfers', 'Lending', 'Taxes'])
  })
})

describe('visibleTreeRows', () => {
  const notIncome = (category: { kind: string }) => category.kind !== 'income'
  const names = (expanded: string[], query = '', selectable = notIncome) =>
    visibleTreeRows(categories, { selectable, expanded: new Set(expanded), query }).map((row) => `${'  '.repeat(row.depth)}${row.category.name}`)

  it('shows the selectable roots, and the children of open ones', () => {
    expect(names([])).toEqual(['Food & Dining', 'Transportation', 'Housing', 'Utilities & Services', 'Government & Legal', 'Savings & Investments', 'Transfers', 'Taxes'])
    expect(names(['c-food_dining']).slice(0, 3)).toEqual(['Food & Dining', '  Groceries', 'Transportation'])
  })

  it('keeps an unselectable parent as the way to a selectable child', () => {
    const onlyLending = (category: { id: string }) => category.id === 'c-lending'
    const rows = visibleTreeRows(categories, { selectable: onlyLending, expanded: new Set(['c-transfers']), query: '' })
    expect(rows.map((row) => [row.category.name, row.selectable])).toEqual([['Transfers', false], ['Lending', true]])
  })

  it('searches every level, showing the matches’ ancestors open', () => {
    expect(names([], 'groc')).toEqual(['Food & Dining', '  Groceries'])
    expect(names([], 'FINES')).toEqual(['Government & Legal', '  Fines'])
    expect(names([], 'income')).toEqual([])
  })
})
