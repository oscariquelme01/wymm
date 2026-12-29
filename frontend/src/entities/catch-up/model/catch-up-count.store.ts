import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { getCatchUpCount } from '../api/get-catch-up-count'

type CatchUpCountState = {
  count: RequestState<number>
  /** Loads the count once; again with `force` (after reviewing) or after an error. */
  loadCount: (options?: { force?: boolean }) => Promise<void>
  /** The count as another answer reported it (catch up's `left`), without asking again. */
  setCount: (count: number) => void
}

export const useCatchUpCountStore = create<CatchUpCountState>((set, get) => {
  // Bumped by every write, so a slow answer can't overwrite a newer `setCount`.
  let version = 0

  return {
    count: idleRequest,
    loadCount: async ({ force = false } = {}) => {
      const { status, data } = get().count
      if (status === 'loading' || (status === 'ready' && !force)) return

      const mine = ++version
      set({ count: { status: 'loading', data, error: null } })
      try {
        const { count } = await getCatchUpCount()
        if (mine === version) set({ count: { status: 'ready', data: count, error: null } })
      } catch (error) {
        console.error(error)
        if (mine === version) set({ count: { status: 'error', data, error: errorMessage(error) } })
      }
    },
    setCount: (count) => {
      version++
      set({ count: { status: 'ready', data: count, error: null } })
    },
  }
})
