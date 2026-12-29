import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { listCategories } from '../api/list-categories'
import type { Category } from './category.schema'

type CategoriesState = {
  categories: RequestState<Category[]>
  /** Loads the categories; again only with `force` (after a change) or after an error. */
  loadCategories: (options?: { force?: boolean }) => Promise<void>
}

export const useCategoriesStore = create<CategoriesState>((set, get) => ({
  categories: idleRequest,
  loadCategories: async ({ force = false } = {}) => {
    const { status, data } = get().categories
    if (status === 'loading' || (status === 'ready' && !force)) return

    set({ categories: { status: 'loading', data, error: null } })
    try {
      set({ categories: { status: 'ready', data: await listCategories(), error: null } })
    } catch (error) {
      console.error(error)
      set({ categories: { status: 'error', data, error: errorMessage(error) } })
    }
  },
}))
