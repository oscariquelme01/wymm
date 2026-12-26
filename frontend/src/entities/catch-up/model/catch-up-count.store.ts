import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { getCatchUpCount } from '../api/get-catch-up-count'

type CatchUpCountState = {
  count: RequestState<number>
  /** Loads the count once; again with `force` (after reviewing) or after an error. */
  loadCount: (options?: { force?: boolean }) => Promise<void>
}

export const useCatchUpCountStore = create<CatchUpCountState>((set, get) => ({
  count: idleRequest,
  loadCount: async ({ force = false } = {}) => {
    const { status, data } = get().count
    if (status === 'loading' || (status === 'ready' && !force)) return

    set({ count: { status: 'loading', data, error: null } })
    try {
      set({ count: { status: 'ready', data: (await getCatchUpCount()).count, error: null } })
    } catch (error) {
      console.error(error)
      set({ count: { status: 'error', data, error: errorMessage(error) } })
    }
  },
}))
