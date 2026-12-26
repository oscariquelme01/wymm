export type RequestStatus = 'idle' | 'loading' | 'ready' | 'error'

/** One request's lifecycle, as kept in a store. */
export type RequestState<T> =
  | { status: 'idle' | 'loading'; data: T | null; error: null }
  | { status: 'ready'; data: T; error: null }
  | { status: 'error'; data: T | null; error: string }

export const idleRequest = { status: 'idle', data: null, error: null } as const

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong'
}
