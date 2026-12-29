import { fetchValidatedJson } from '@shared/api'
import { categoryListSchema, type Category } from '../model/category.schema'
import { listCategoriesMock } from './list-categories.mock'

export function listCategories(): Promise<Category[]> {
  if (import.meta.env.MODE === 'mock') return listCategoriesMock()
  return fetchValidatedJson('/categories', categoryListSchema)
}
