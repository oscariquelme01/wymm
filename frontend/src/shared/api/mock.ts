// Helpers for the `*.mock.ts` files next to each API call, used by `npm run dev:mock`
// (`import.meta.env.MODE === 'mock'`). Production builds drop them: the branch is static.

/** A network-ish pause, so loading states show up in mock mode. */
export function mockDelay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** A fresh copy, so callers can't mutate the mock data by accident. */
export function mockClone<T>(value: T): T {
  return structuredClone(value)
}
