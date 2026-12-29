import { mockClone, mockDelay } from '@shared/api'
import { categoryListSchema, type Category } from '../model/category.schema'

const root = (systemKey: string, name: string, kind: Category['kind']): Category => ({
  id: `cat-${systemKey}`, name, parentId: null, kind, isSystem: true, systemKey,
})
const child = (id: string, name: string, parentKey: string, kind: Category['kind'] = 'expense'): Category => ({
  id, name, parentId: `cat-${parentKey}`, kind, isSystem: false, systemKey: null,
})

// The backend's fixed roots (root-categories.ts) and a few children of the user's. Ids are
// shared by other mocks (`cat-food_dining`, `cat-income`). Built on first use:
// a top-level call would keep this module (and its data) in production bundles.
let categories: readonly Category[] | undefined

export const categoriesMock = (): readonly Category[] => (categories ??= [
  root('housing', 'Housing', 'expense'),
  root('food_dining', 'Food & Dining', 'expense'),
  root('shopping', 'Shopping & Retail', 'expense'),
  root('utilities', 'Utilities & Services', 'expense'),
  root('entertainment', 'Entertainment & Recreation', 'expense'),
  root('transportation', 'Transportation', 'expense'),
  root('health_fitness', 'Health & Fitness', 'expense'),
  root('government_legal', 'Government & Legal', 'expense'),
  root('gifts', 'Gifts', 'expense'),
  root('income', 'Income', 'income'),
  root('savings_investments', 'Savings & Investments', 'excluded'),
  root('transfers', 'Transfers', 'excluded'),
  child('cat-groceries', 'Groceries', 'food_dining'),
  child('cat-restaurants', 'Restaurants', 'food_dining'),
  child('cat-vehicle', 'Vehicle Expenses', 'transportation'),
  child('cat-freelance', 'Freelance', 'income', 'income'),
  child('cat-lending', 'Lending', 'transfers', 'excluded'),
  child('cat-debt-repayments', 'Debt repayments', 'transfers', 'excluded'),
])

/** Mock of `listCategories`, for `npm run dev:mock`. */
export async function listCategoriesMock(): Promise<Category[]> {
  await mockDelay()
  return categoryListSchema.parse(mockClone(categoriesMock()))
}
