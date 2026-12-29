import { create } from 'zustand'
import { useCatchUpCountStore } from '@entities/catch-up'
import { useCategoriesStore } from '@entities/category'
import { useTreasuryStore } from '@entities/treasury'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { listCatchUp } from '../api/list-catch-up'
import { resolveCatchUpItem } from '../api/resolve-catch-up-item'
import { undoCatchUpItem } from '../api/undo-catch-up-item'
import { resolveBody, type Draft } from './card'
import type { CatchUpItem } from './catch-up.schema'
import { emptyQueue, finish, queuePhase, reopen, resume, startDeck, undoTarget, type QueueState } from './queue'

type CatchUpState = {
  /** The session's items, oldest first (fixed when the session starts). */
  items: RequestState<CatchUpItem[]>
  queue: QueueState
  drafts: Record<string, Draft>
  /** Calls on their way. The deck doesn't wait for them: it moves on and rolls back on failure. */
  inFlight: Record<string, 'resolve' | 'undo'>
  /** The API's message when a resolve or undo failed. */
  actionError: { id: string; message: string } | null

  /** Starts a session (categories, then the queue), unless one is under way. */
  load: () => Promise<void>
  updateDraft: (id: string, patch: Partial<Draft>) => void
  /** Files the current item with `draft`, if it's complete. `true` when the deck moved on. */
  resolve: (draft: Draft) => boolean
  later: () => void
  /** Takes back the last confirm or Later. */
  undo: () => void
  /** Brings an item to the front (`?item=`), unless it's done. */
  open: (id: string) => void
  resume: () => void
}

export const useCatchUpStore = create<CatchUpState>((set, get) => {
  // The latest request per kind, so a slow answer can't overwrite a newer one.
  let itemsRequest = 0
  let countRequest = 0

  /** The nav badge, from the latest answer only. */
  async function reportLeft(request: Promise<{ left: number }>) {
    const mine = ++countRequest
    const { left } = await request
    if (mine === countRequest) useCatchUpCountStore.getState().setCount(left)
  }

  const settle = (id: string) => set((state) => {
    const inFlight = { ...state.inFlight }
    delete inFlight[id]
    return { inFlight }
  })

  /** The call behind an optimistic change to the deck; on failure `rollback` and say why. */
  async function send(id: string, call: () => Promise<{ left: number }>, rollback: (queue: QueueState) => QueueState) {
    try {
      await reportLeft(call())
      // Invoices, payments and business expenses move the reserves.
      void useTreasuryStore.getState().loadTreasury({ force: true })
    } catch (error) {
      console.error(error)
      set((state) => ({ queue: rollback(state.queue), actionError: { id, message: errorMessage(error) } }))
    } finally {
      settle(id)
    }
  }

  return {
    items: idleRequest,
    queue: emptyQueue,
    drafts: {},
    inFlight: {},
    actionError: null,

    load: async () => {
      const { items, queue } = get()
      if (items.status === 'loading' || (items.status === 'ready' && queuePhase(queue) !== 'done')) return

      // The payment card shows the reserves: have them ready.
      void useTreasuryStore.getState().loadTreasury()
      const mine = ++itemsRequest
      set({ items: { status: 'loading', data: items.data, error: null } })
      try {
        await useCategoriesStore.getState().loadCategories()
        const { categories } = useCategoriesStore.getState()
        if (!categories.data) throw new Error(categories.error ?? 'Couldn’t load your categories')
        const server = await listCatchUp()
        if (mine !== itemsRequest) return
        useCatchUpCountStore.getState().setCount(server.length)

        // Back after finishing, with nothing new: the finished session (and its summary) stays.
        if (items.status === 'ready' && server.length === 0) {
          set({ items: { status: 'ready', data: items.data!, error: null } })
          return
        }
        set({
          items: { status: 'ready', data: server, error: null },
          queue: startDeck(server.map((item) => item.id)),
          drafts: {},
          inFlight: {},
          actionError: null,
        })
      } catch (error) {
        console.error(error)
        if (mine === itemsRequest) set((state) => ({ items: { status: 'error', data: state.items.data, error: errorMessage(error) } }))
      }
    },

    updateDraft: (id, patch) => set((state) => ({ drafts: { ...state.drafts, [id]: { ...state.drafts[id], ...patch } } })),

    resolve: (draft) => {
      const id = get().queue.currentId
      const item = get().items.data?.find((entry) => entry.id === id)
      const body = item ? resolveBody(item, draft, useTreasuryStore.getState().treasury.data?.rates) : null
      if (!id || !body || get().inFlight[id]) return false
      set((state) => ({
        drafts: { ...state.drafts, [id]: draft },
        queue: finish(state.queue, 'done', id),
        inFlight: { ...state.inFlight, [id]: 'resolve' },
        actionError: null,
      }))
      // Not filed: the card comes back to the front, as it was.
      void send(id, () => resolveCatchUpItem(id, body), (queue) => reopen(queue, id))
      return true
    },

    later: () => {
      if (get().queue.currentId === null) return
      set((state) => ({ queue: finish(state.queue, 'later'), actionError: null }))
    },

    undo: () => {
      const target = undoTarget(get().queue)
      if (!target || get().inFlight[target.id]) return
      const id = target.id
      set((state) => ({
        queue: reopen(state.queue, id),
        actionError: null,
        ...(target.act === 'done' ? { inFlight: { ...state.inFlight, [id]: 'undo' } } : {}),
      }))
      // Still filed if the undo fails: back to done.
      if (target.act === 'done') void send(id, () => undoCatchUpItem(id), (queue) => finish(queue, 'done', id))
    },

    open: (id) => {
      const { queue } = get()
      if (!queue.ids.includes(id) || queue.acts[id] === 'done') return
      set((state) => ({ queue: reopen(state.queue, id), actionError: null }))
    },

    resume: () => set((state) => ({ queue: resume(state.queue), actionError: null })),
  }
})
