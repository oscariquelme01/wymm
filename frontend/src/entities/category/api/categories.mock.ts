import { HttpError, mockClone, mockDelay } from '@shared/api'
import { categoryListSchema, categorySchema, type Category } from '../model/category.schema'

const root = (systemKey: string, name: string, kind: Category['kind']): Category => ({
  id: `cat-${systemKey}`, name, parentId: null, kind, isSystem: true, systemKey,
})
const child = (id: string, name: string, parentKey: string, kind: Category['kind'] = 'expense'): Category => ({
  id, name, parentId: `cat-${parentKey}`, kind, isSystem: false, systemKey: null,
})

// The backend's fixed roots (root-categories.ts) and a few children of the user's, in memory so
// Categories' changes show everywhere. Ids are shared by other mocks (`cat-food_dining`,
// `cat-income`). Built on first use: a top-level call would keep this data in production bundles.
let categories: Category[] | undefined

export const categoriesMock = (): Category[] => (categories ??= [
  root('housing', 'Housing', 'expense'),
  root('food_dining', 'Food & Dining', 'expense'),
  root('shopping', 'Shopping & Retail', 'expense'),
  root('utilities', 'Utilities & Services', 'expense'),
  root('entertainment', 'Entertainment & Recreation', 'expense'),
  root('transportation', 'Transportation', 'expense'),
  root('health_fitness', 'Health & Fitness', 'expense'),
  root('government_legal', 'Government & Legal', 'expense'),
  root('gifts', 'Gifts', 'expense'),
  root('taxes', 'Taxes', 'expense'),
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

// Mocks of `categories.ts`, for `npm run dev:mock`.

export async function listCategoriesMock(): Promise<Category[]> {
  await mockDelay()
  return categoryListSchema.parse(mockClone(categoriesMock()))
}

const checkName = (name: string) => {
  if (!name.trim()) throw new HttpError(400, 'name should not be empty')
  return name.trim()
}

const userCategory = (id: string) => {
  const category = categoriesMock().find((entry) => entry.id === id)
  if (!category) throw new HttpError(404, 'Category not found')
  if (category.isSystem) throw new HttpError(403, 'System categories cannot be changed')
  return category
}

export async function createCategoryMock(name: string, parentId: string): Promise<Category> {
  await mockDelay(200)
  const parent = categoriesMock().find((entry) => entry.id === parentId)
  if (!parent) throw new HttpError(404, 'Parent category not found')
  const category: Category = { id: `cat-user-${Date.now().toString(36)}`, name: checkName(name), parentId, kind: parent.kind, isSystem: false, systemKey: null }
  categoriesMock().push(category)
  return categorySchema.parse(mockClone(category))
}

export async function renameCategoryMock(id: string, name: string): Promise<Category> {
  await mockDelay(200)
  const category = userCategory(id)
  category.name = checkName(name)
  return categorySchema.parse(mockClone(category))
}

/** Its children go to its parent (its transactions too, on the real API). */
export async function deleteCategoryMock(id: string): Promise<void> {
  await mockDelay(200)
  const category = userCategory(id)
  for (const child of categoriesMock()) if (child.parentId === id) child.parentId = category.parentId
  categories = categoriesMock().filter((entry) => entry.id !== id)
}
