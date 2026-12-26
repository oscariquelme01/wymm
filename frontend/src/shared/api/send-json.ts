import type { z } from 'zod'
import { apiFetch } from './api-fetch'
import { fetchValidatedJson } from './fetch-validated-json'

type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE'

function jsonOptions(method: Method, body: unknown): RequestInit {
  return body === undefined
    ? { method }
    : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

/** Sends `body` as JSON and checks the JSON response against `schema`. */
export function sendJson<T>(path: string, method: Method, body: unknown, schema: z.ZodType<T>): Promise<T> {
  return fetchValidatedJson(path, schema, jsonOptions(method, body))
}

/** Sends `body` (if any) to an endpoint that answers with no body (204), such as a delete. */
export async function sendCommand(path: string, method: Method, body?: unknown): Promise<void> {
  await apiFetch(path, jsonOptions(method, body))
}
