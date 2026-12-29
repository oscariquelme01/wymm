import { fetchValidatedJson, sendCommand, sendJson } from '@shared/api'
import { categoryListSchema, categorySchema, type Category } from '../model/category.schema'
import { createCategoryMock, deleteCategoryMock, listCategoriesMock, renameCategoryMock } from './categories.mock'

export function listCategories(): Promise<Category[]> {
  if (import.meta.env.MODE === 'mock') return listCategoriesMock()
  return fetchValidatedJson('/categories', categoryListSchema)
}

/** A user category under `parentId`; it counts like its parent. 400 for an empty name. */
export function createCategory(name: string, parentId: string): Promise<Category> {
  if (import.meta.env.MODE === 'mock') return createCategoryMock(name, parentId)
  return sendJson('/categories', 'POST', { name, parentId }, categorySchema)
}

/** 403 for the fixed (system) ones. */
export function renameCategory(id: string, name: string): Promise<Category> {
  if (import.meta.env.MODE === 'mock') return renameCategoryMock(id, name)
  return sendJson(`/categories/${encodeURIComponent(id)}`, 'PATCH', { name }, categorySchema)
}

/** Its children and transactions move to its parent. 403 for the fixed (system) ones. */
export function deleteCategory(id: string): Promise<void> {
  if (import.meta.env.MODE === 'mock') return deleteCategoryMock(id)
  return sendCommand(`/categories/${encodeURIComponent(id)}`, 'DELETE')
}
