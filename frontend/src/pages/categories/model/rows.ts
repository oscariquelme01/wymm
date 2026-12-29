import { treeOrder, type Category } from '@entities/category'
import type { Summary } from '@entities/summary'

export type CategoryRow = {
  category: Category
  /** 0 for a root (fixed), 1 for a user category under it. */
  depth: number
  /** This period's money, subcategories included; `null` for ones that don't count (and while loading). */
  amount: number | null
  /** Fixed roots take children; user categories can be renamed and deleted. */
  action: 'add-child' | 'edit'
}

/** Each root, then its subcategories, with their money in `summary`. */
export function categoryRows(categories: readonly Category[], summary: Summary | null): CategoryRow[] {
  const totals = new Map(summary?.byCategory.map((entry) => [entry.categoryId, entry.total]))
  const depthOf = (category: Category) => (category.parentId && categories.some((entry) => entry.id === category.parentId) ? 1 : 0)
  return treeOrder(categories).map((category) => {
    const total = totals.get(category.id)
    const amount = !summary || category.kind === 'excluded' ? null : category.kind === 'income' ? total?.income ?? 0 : total?.spending ?? 0
    return {
      category,
      depth: depthOf(category),
      amount,
      action: category.isSystem && category.parentId === null ? 'add-child' : 'edit',
    }
  })
}

/** This month as `{ startDate, endDate }` (inclusive), and its name: `December`. */
export function thisMonth(today = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  const year = today.getFullYear()
  const month = today.getMonth() + 1
  const lastDay = new Date(year, month, 0).getDate()
  return {
    startDate: `${year}-${pad(month)}-01`,
    endDate: `${year}-${pad(month)}-${pad(lastDay)}`,
    name: new Intl.DateTimeFormat('en-US', { month: 'long' }).format(today),
  }
}
