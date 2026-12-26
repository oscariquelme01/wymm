import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { listAccounts } from '../api/list-accounts'
import type { Account } from './account.schema'

type AccountsState = {
  accounts: RequestState<Account[]>
  /** Loads the accounts; again only with `force` (after a change) or after an error. */
  loadAccounts: (options?: { force?: boolean }) => Promise<void>
}

export const useAccountsStore = create<AccountsState>((set, get) => ({
  accounts: idleRequest,
  loadAccounts: async ({ force = false } = {}) => {
    const { status, data } = get().accounts
    if (status === 'loading' || (status === 'ready' && !force)) return

    set({ accounts: { status: 'loading', data, error: null } })
    try {
      set({ accounts: { status: 'ready', data: await listAccounts(), error: null } })
    } catch (error) {
      console.error(error)
      set({ accounts: { status: 'error', data, error: errorMessage(error) } })
    }
  },
}))
