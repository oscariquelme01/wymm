import { describe, expect, it } from 'vitest'
import { deckPosition, emptyQueue, finish, nextAfterCurrent, queueCounts, queuePhase, reopen, resume, startDeck, undoTarget, type QueueState } from '@pages/catch-up/model/queue'

const start: QueueState = { ...emptyQueue, ids: ['a', 'b', 'c'], currentId: 'a' }

describe('queue', () => {
  it('moves to the next open item after Confirm or Later, wrapping around', () => {
    const afterA = finish(start, 'done')
    expect(afterA).toMatchObject({ currentId: 'b', acts: { a: 'done' }, order: ['a'] })
    const afterC = finish({ ...afterA, currentId: 'c' }, 'later')
    expect(afterC.currentId).toBe('b')
    expect(queueCounts(afterC)).toEqual({ left: 2, later: 1 })
  })

  it('is done when everything was confirmed, paused when some were put off', () => {
    const done = finish(finish(finish(start, 'done'), 'done'), 'done')
    expect(done.currentId).toBeNull()
    expect(queuePhase(done)).toBe('done')
    expect(queueCounts(done).left).toBe(0)

    const paused = finish(finish(finish(start, 'done'), 'later'), 'done')
    expect(queuePhase(paused)).toBe('paused')
  })

  it('undoes the last thing handled, making it current again', () => {
    const state = finish(finish(start, 'done'), 'later')
    expect(undoTarget(state)).toEqual({ id: 'b', act: 'later' })
    const back = reopen(state, 'b')
    expect(back).toMatchObject({ currentId: 'b', acts: { a: 'done' }, order: ['a'] })
    expect(undoTarget(back)).toEqual({ id: 'a', act: 'done' })
    expect(undoTarget(start)).toBeNull()
  })

  it('reviews the put-off ones again from the first', () => {
    const paused = finish(finish(finish(start, 'later'), 'done'), 'later')
    const resumed = resume(paused)
    expect(resumed).toMatchObject({ currentId: 'a', acts: { b: 'done' }, order: ['b'] })
  })

  it('starts at the first card and counts position and progress', () => {
    const deck = startDeck(['a', 'b', 'c'])
    expect(deck).toEqual(start)
    expect(deckPosition(deck)).toEqual({ position: 1, total: 3, progress: 0 })
    expect(deckPosition(finish(deck, 'later'))).toMatchObject({ position: 2, progress: 1 / 3 })
    const through = finish(finish(finish(deck, 'done'), 'done'), 'done')
    expect(deckPosition(through)).toEqual({ position: 3, total: 3, progress: 1 })
    expect(deckPosition(startDeck([]))).toEqual({ position: 0, total: 0, progress: 1 })
  })

  it('knows the card waiting behind the current one', () => {
    expect(nextAfterCurrent(start)).toBe('b')
    expect(nextAfterCurrent({ ...start, acts: { b: 'done', c: 'later' } })).toBeNull()
  })
})
