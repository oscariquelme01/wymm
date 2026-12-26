// Zustand's testing recipe: wrap `create` so every store records its initial state, and reset all
// of them between tests. tests/setup.ts mocks `zustand` with `mockZustand`.
import { act } from '@testing-library/react'
import type * as Zustand from 'zustand'

const resets = new Set<() => void>()

export function mockZustand(actual: typeof Zustand): typeof Zustand {
  function createWithReset<T>(initializer: Zustand.StateCreator<T, [], []>) {
    const store = actual.create(initializer)
    const initialState = store.getInitialState()
    resets.add(() => store.setState(initialState, true))
    return store
  }

  const create = (<T>(initializer?: Zustand.StateCreator<T, [], []>) =>
    initializer ? createWithReset(initializer) : createWithReset) as typeof Zustand.create

  return { ...actual, create }
}

export function resetAllStores() {
  act(() => {
    for (const reset of resets) reset()
  })
}
