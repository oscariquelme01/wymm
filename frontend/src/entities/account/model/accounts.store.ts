import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { listAccounts, updateAccountRole } from '../api/accounts'
import type { Account, AccountRole } from './account.schema'

type AccountsState = {
  accounts: RequestState<Account[]>
  /** Loads the accounts; again only with `force` (after a change) or after an error. */
  loadAccounts: (options?: { force?: boolean }) => Promise<void>
  /** Changes an account's role at once, putting it back if the API says no. The API's message, or `null`. */
  setRole: (id: string, role: AccountRole | null) => Promise<string | null>
}

export const useAccountsStore = create<AccountsState>((set, get) => {
  const replace = (id: string, account: Account) => set((state) => ({
    accounts: { status: 'ready', data: (state.accounts.data ?? []).map((entry) => (entry.id === id ? account : entry)), error: null },
  }))

  return {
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
    setRole: async (id, role) => {
      const before = get().accounts.data?.find((account) => account.id === id)
      if (!before) return null
      replace(id, { ...before, role })
      try {
        replace(id, await updateAccountRole(id, role))
        return null
      } catch (error) {
        console.error(error)
        replace(id, before)
        return errorMessage(error)
      }
    },
  }
})
