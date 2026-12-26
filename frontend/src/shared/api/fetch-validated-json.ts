import type { z } from 'zod'
import { apiFetch } from './api-fetch'

/** A request whose JSON response is checked against `schema`. Bodyless responses: `sendJson`. */
export async function fetchValidatedJson<T>(path: string, schema: z.ZodType<T>, options: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, options)
  const payload: unknown = await response.json()
  return schema.parse(payload)
}
