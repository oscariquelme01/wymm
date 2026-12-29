import type { Category } from '@entities/category'

/** What a card is filed as: a category, or "Payback or refund" (grouped with the expense it pays back). */
export type Choice = { kind: 'payback' } | { kind: 'category'; categoryId: string }

/**
 * The categories an item can take. Money out: expenses and the ones that don't count (no Income).
 * Money in: any (an expense category for money back booked straight to it).
 */
export const selectableFor = (inflow: boolean) => (category: Category) => inflow || category.kind !== 'income'
