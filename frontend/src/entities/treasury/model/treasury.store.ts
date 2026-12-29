import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { getTreasury } from '../api/treasury'
import type { Treasury } from './treasury.schema'

type TreasuryState = {
  treasury: RequestState<Treasury>
  /** Loads it; again only with `force` (after anything that moves a reserve) or after an error. */
  loadTreasury: (options?: { force?: boolean }) => Promise<void>
  /** An answer that already is the treasury (an adjustment's). */
  setTreasury: (treasury: Treasury) => void
}

export const useTreasuryStore = create<TreasuryState>((set, get) => {
  let request = 0
  return {
    treasury: idleRequest,
    loadTreasury: async ({ force = false } = {}) => {
      const { status, data } = get().treasury
      if ((status === 'loading' && !force) || (status === 'ready' && !force)) return
      const mine = ++request
      set({ treasury: { status: 'loading', data, error: null } })
      try {
        const treasury = await getTreasury()
        if (mine === request) set({ treasury: { status: 'ready', data: treasury, error: null } })
      } catch (error) {
        console.error(error)
        if (mine === request) set({ treasury: { status: 'error', data, error: errorMessage(error) } })
      }
    },
    setTreasury: (treasury) => {
      request++
      set({ treasury: { status: 'ready', data: treasury, error: null } })
    },
  }
})
