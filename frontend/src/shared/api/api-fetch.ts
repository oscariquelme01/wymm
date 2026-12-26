import { env } from '@shared/config'
import { HttpError } from './http-error'

/** A request to the API (`env.apiBaseUrl` + `path`), throwing `HttpError` unless it succeeds. */
export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers)
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')

  const response = await fetch(joinUrl(env.apiBaseUrl, path), { ...options, headers })
  if (!response.ok) throw new HttpError(response.status, await readErrorMessage(response))
  return response
}

/** Query string from the defined values only: `{ a: 1, b: undefined }` → `?a=1`. */
export function toQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

// Nest answers errors with `{ statusCode, message }`; `message` may be a list.
async function readErrorMessage(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'message' in body) {
      const { message } = body
      if (typeof message === 'string') return message
      if (Array.isArray(message)) return message.join(', ')
    }
  } catch {
    // Not JSON: keep the generic message.
  }
  return undefined
}
