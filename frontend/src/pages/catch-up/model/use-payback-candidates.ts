import { useEffect, useState } from 'react'
import { errorMessage } from '@shared/api'
import { listPaybackCandidates } from '../api/list-payback-candidates'
import type { PaybackCandidate } from './catch-up.schema'

const DEBOUNCE_MS = 200
const LIMIT = 5

type Result = { key: string; candidates: PaybackCandidate[]; error: string | null }

/**
 * Up to five expenses `itemId` could pay back, newest first, searched by `query` (debounced). While a new
 * search runs, the last answer stays on screen; answers for an older search are dropped.
 */
export function usePaybackCandidates(itemId: string, query: string) {
  const q = query.trim()
  const key = `${itemId}\n${q}`
  const [result, setResult] = useState<Result | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      listPaybackCandidates(itemId, { q, limit: LIMIT })
        .then((candidates) => {
          if (!cancelled) setResult({ key, candidates, error: null })
        })
        .catch((error: unknown) => {
          console.error(error)
          if (!cancelled) setResult({ key, candidates: [], error: errorMessage(error) })
        })
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [itemId, q, key, attempt])

  const current = result?.key === key ? result : null
  return {
    status: current ? (current.error ? 'error' : 'ready') : 'loading',
    candidates: current?.candidates ?? (result && !result.error ? result.candidates : []),
    retry: () => setAttempt((count) => count + 1),
  } as const
}
