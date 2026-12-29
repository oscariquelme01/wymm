// The deck as a pure state machine. Its order is fixed when the session starts; confirmed items
// stay in it (done), so position and progress read naturally and Undo can bring them back.

/** `done`: confirmed (the API has it). `later`: put off for this session (client only). */
export type Act = 'done' | 'later'

export type QueueState = {
  /** Every item of the session, in deck order. */
  ids: string[]
  acts: Record<string, Act>
  /** Items handled, most recent last: what Undo walks back. */
  order: string[]
  /** The card on screen; `null` once nothing is left to look at. */
  currentId: string | null
}

export const emptyQueue: QueueState = { ids: [], acts: {}, order: [], currentId: null }

/** The first item after `fromId` (wrapping around) with nothing done to it; else `null`. */
export function nextOpen(state: Pick<QueueState, 'ids' | 'acts'>, fromId: string | null = null): string | null {
  const start = fromId === null ? -1 : state.ids.indexOf(fromId)
  for (let step = 1; step <= state.ids.length; step++) {
    const id = state.ids[(start + step + state.ids.length) % state.ids.length]!
    if (!state.acts[id]) return id
  }
  return null
}

/** Confirm or Later on a card (the current one by default): mark it and move on to the next open one. */
export function finish(state: QueueState, how: Act, id: string | null = state.currentId): QueueState {
  if (id === null || !state.ids.includes(id)) return state
  const acts = { ...state.acts, [id]: how }
  return {
    ...state,
    acts,
    order: [...state.order.filter((entry) => entry !== id), id],
    currentId: nextOpen({ ids: state.ids, acts }, id),
  }
}

/** Opens an item (a queue click, Undo, `?item=`): it's current again, whatever was done to it. */
export function reopen(state: QueueState, id: string): QueueState {
  if (!state.ids.includes(id)) return state
  const acts = { ...state.acts }
  delete acts[id]
  return { ...state, acts, order: state.order.filter((entry) => entry !== id), currentId: id }
}

/** What Undo would bring back: the last thing handled. */
export function undoTarget(state: QueueState): { id: string; act: Act } | null {
  const id = state.order.at(-1)
  const act = id === undefined ? undefined : state.acts[id]
  return id !== undefined && act ? { id, act } : null
}

/** "Review them now": forget every Later and go to the first open item. */
export function resume(state: QueueState): QueueState {
  const acts = Object.fromEntries(Object.entries(state.acts).filter(([, act]) => act === 'done'))
  return {
    ...state,
    acts,
    order: state.order.filter((id) => acts[id]),
    currentId: nextOpen({ ids: state.ids, acts }),
  }
}

export type QueuePhase = 'card' | 'done' | 'paused'

export function queuePhase(state: QueueState): QueuePhase {
  if (state.currentId !== null) return 'card'
  return Object.values(state.acts).some((act) => act === 'later') ? 'paused' : 'done'
}

export function queueCounts(state: QueueState): { left: number; later: number } {
  const acts = Object.values(state.acts)
  return {
    left: state.ids.length - acts.filter((act) => act === 'done').length,
    later: acts.filter((act) => act === 'later').length,
  }
}

/** A new session over `ids` (already in deck order), starting at the first. */
export function startDeck(ids: readonly string[]): QueueState {
  return { ids: [...ids], acts: {}, order: [], currentId: ids[0] ?? null }
}

/** `3 of 13`: the card on screen (or the last, once through), and how much of the deck is handled. */
export function deckPosition(state: QueueState): { position: number; total: number; progress: number } {
  const total = state.ids.length
  const handled = Object.keys(state.acts).length
  return {
    position: state.currentId === null ? total : Math.min(total, handled + 1),
    total,
    progress: total ? handled / total : 1,
  }
}

/** The open item after the current one: the card peeking out behind it. */
export function nextAfterCurrent(state: QueueState): string | null {
  if (state.currentId === null) return null
  const next = nextOpen({ ids: state.ids, acts: { ...state.acts, [state.currentId]: 'later' } }, state.currentId)
  return next === state.currentId ? null : next
}
