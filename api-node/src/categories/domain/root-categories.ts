import { CategoryKind } from './category.entity'

/**
 * The static roots of the category tree. They are created by the initial
 * migration and can't be created, renamed, moved or deleted through the API.
 * Users add their own categories underneath them.
 *
 * Code refers to roots by `systemKey`, never by name or id. Adding a root
 * means adding it here AND in a migration (a test checks they match).
 */
export const ROOT_CATEGORIES = [
  { systemKey: 'housing', name: 'Housing', kind: 'expense' },
  { systemKey: 'food_dining', name: 'Food & Dining', kind: 'expense' },
  { systemKey: 'shopping', name: 'Shopping & Retail', kind: 'expense' },
  { systemKey: 'utilities', name: 'Utilities & Services', kind: 'expense' },
  {
    systemKey: 'entertainment',
    name: 'Entertainment & Recreation',
    kind: 'expense',
  },
  { systemKey: 'transportation', name: 'Transportation', kind: 'expense' },
  { systemKey: 'health_fitness', name: 'Health & Fitness', kind: 'expense' },
  {
    systemKey: 'government_legal',
    name: 'Government & Legal',
    kind: 'expense',
  },
  { systemKey: 'gifts', name: 'Gifts', kind: 'expense' },
  // Income tax (IRPF) and Autónomo; invoices add their IRPF here (docs/totals.md).
  { systemKey: 'taxes', name: 'Taxes', kind: 'expense' },
  { systemKey: 'income', name: 'Income', kind: 'income' },
  {
    systemKey: 'savings_investments',
    name: 'Savings & Investments',
    kind: 'excluded',
  },
  { systemKey: 'transfers', name: 'Transfers', kind: 'excluded' },
] as const satisfies ReadonlyArray<{
  systemKey: string
  name: string
  kind: CategoryKind
}>

export type RootCategoryKey = (typeof ROOT_CATEGORIES)[number]['systemKey']
