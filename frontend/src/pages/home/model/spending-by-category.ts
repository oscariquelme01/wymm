import type { Summary } from './analytics.schema'
import type { Category } from '@entities/category'

export type CategorySpending = {
  categoryId: string
  name: string
  amount: number
  /** A CSS colour, the same for the category in every period. */
  color: string
}

// Bound to the category, not its rank, so colours don't shuffle between periods. The first seven
// are the design's; Housing and Gifts weren't drawn.
const rootColors: Record<string, string> = {
  food_dining: 'var(--color-chart-1)',
  government_legal: 'var(--color-chart-2)',
  utilities: 'var(--color-chart-3)',
  shopping: 'var(--color-chart-4)',
  entertainment: 'var(--color-chart-5)',
  transportation: 'var(--color-chart-6)',
  health_fitness: 'var(--color-chart-7)',
  housing: 'var(--color-chart-8)',
  gifts: 'var(--color-chart-9)',
}

export type DonutSegment = { item: CategorySpending; length: number; offset: number }

// On a circle of circumference 100 (r = 100 / 2π), so lengths are percentages.
const GAP = 0.7

/**
 * Stroke dash lengths and offsets per item, clockwise from 12 o'clock (offset 25), with a 0.7 gap
 * between segments when there's more than one.
 */
export function donutSegments(items: readonly CategorySpending[]): DonutSegment[] {
  const total = items.reduce((sum, item) => sum + item.amount, 0)
  const gap = items.length > 1 ? GAP : 0
  const drawable = 100 - gap * items.length
  return items.reduce<{ segments: DonutSegment[]; start: number }>(({ segments, start }, item) => {
    const length = total > 0 ? (item.amount / total) * drawable : 0
    return { segments: [...segments, { item, length, offset: 25 - start }], start: start + length + gap }
  }, { segments: [], start: 0 }).segments
}

/** Spending per root expense category (subcategories included), largest first; none at zero. */
export function spendingByRoot(summary: Summary, categories: readonly Category[]): CategorySpending[] {
  const totals = new Map(summary.byCategory.map((entry) => [entry.categoryId, entry.total.spending]))
  return categories
    .filter((category) => category.parentId === null && category.kind === 'expense')
    .map((category) => ({
      categoryId: category.id,
      name: category.name,
      amount: totals.get(category.id) ?? 0,
      color: (category.systemKey && rootColors[category.systemKey]) || 'var(--color-muted-foreground)',
    }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}
