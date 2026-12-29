import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { deleteGroup, updateGroup, updateTransaction } from '../api/edit-activity'
import { getActivityItem, listActivity } from '../api/list-activity'
import type { ActivityItem, TransactionPatch } from './activity.schema'
import type { ActivityQuery } from './filters'

type ActivityState = {
  /** The list for `loadedKey` (the query it answers). */
  items: RequestState<ActivityItem[]>
  loadedKey: string | null
  /** The list's URL query, so the details page can go back to the same list. */
  listSearch: string
  /** `/activity/:id` for an item that isn't in the list. */
  detail: { id: string; request: RequestState<ActivityItem> } | null
  /** Desktop: the item open in the drawer. */
  selectedId: string | null
  /** An edit on its way, and the API's message when the last one failed. */
  saving: string | null
  editError: { id: string; message: string } | null

  setListSearch: (search: string) => void
  select: (id: string | null) => void
  /** (Re)loads the list for `query`; an older query's answer can't land. */
  load: (query: ActivityQuery) => Promise<void>
  loadDetail: (id: string) => Promise<void>
  /** Saves a name or category (a group's on the group). `true` once saved and reloaded. */
  edit: (item: ActivityItem, patch: TransactionPatch) => Promise<boolean>
  /**
   * Takes a transaction out of a group; with fewer than two left the group is dissolved. Answers
   * what to show next (the group, or the transaction that's left), or `null` if it failed.
   */
  unlink: (group: ActivityItem, transactionId: string) => Promise<string | null>
}

export const queryKey = (query: ActivityQuery) => JSON.stringify(query)

export const useActivityStore = create<ActivityState>((set, get) => {
  let request = 0
  let detailRequest = 0
  let lastQuery: ActivityQuery | null = null

  async function save(id: string, call: () => Promise<void>): Promise<boolean> {
    if (get().saving) return false
    set({ saving: id, editError: null })
    try {
      await call()
      const { detail } = get()
      await Promise.all([lastQuery ? get().load(lastQuery) : null, detail?.id === id ? get().loadDetail(id) : null])
      return true
    } catch (error) {
      console.error(error)
      set({ editError: { id, message: errorMessage(error) } })
      return false
    } finally {
      set({ saving: null })
    }
  }

  return {
    items: idleRequest,
    loadedKey: null,
    listSearch: '',
    detail: null,
    selectedId: null,
    saving: null,
    editError: null,

    setListSearch: (listSearch) => set({ listSearch }),
    select: (selectedId) => set({ selectedId, editError: null }),

    load: async (query) => {
      lastQuery = query
      const key = queryKey(query)
      const { loadedKey, items } = get()
      const mine = ++request
      // Another query's rows don't stay on screen while this one loads.
      const kept = loadedKey === key ? items.data : null
      set({ items: { status: 'loading', data: kept, error: null } })
      try {
        const data = await listActivity(query)
        if (mine === request) set({ items: { status: 'ready', data, error: null }, loadedKey: key })
      } catch (error) {
        console.error(error)
        if (mine === request) set({ items: { status: 'error', data: kept, error: errorMessage(error) } })
      }
    },

    loadDetail: async (id) => {
      const mine = ++detailRequest
      const kept = get().detail?.id === id ? get().detail!.request.data : null
      set({ detail: { id, request: { status: 'loading', data: kept, error: null } } })
      try {
        const data = await getActivityItem(id)
        if (mine === detailRequest) set({ detail: { id, request: { status: 'ready', data, error: null } } })
      } catch (error) {
        console.error(error)
        if (mine === detailRequest) set({ detail: { id, request: { status: 'error', data: kept, error: errorMessage(error) } } })
      }
    },

    edit: (item, patch) => save(item.id, () => (item.kind === 'group' ? updateGroup(item.id, patch) : updateTransaction(item.id, patch))),

    unlink: async (group, transactionId) => {
      const left = group.members.filter((member) => member.id !== transactionId)
      if (left.length >= 2) {
        return (await save(group.id, () => updateGroup(group.id, { removeTransactionIds: [transactionId] }))) ? group.id : null
      }
      return (await save(group.id, () => deleteGroup(group.id))) ? left[0]?.id ?? null : null
    },
  }
})
