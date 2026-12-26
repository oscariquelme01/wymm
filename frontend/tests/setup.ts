import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { mockZustand, resetAllStores } from './mocks/zustand'
import { server } from './msw/server'
import { installBrowserStubs } from './utils/browser'

// Every Zustand store goes back to its initial state after each test.
vi.mock('zustand', async (importOriginal) => mockZustand(await importOriginal()))

installBrowserStubs()

// A request no handler answers fails the test instead of reaching the network.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetAllStores()
})

afterAll(() => server.close())
