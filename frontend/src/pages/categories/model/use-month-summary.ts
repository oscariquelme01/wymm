import { useCallback, useEffect, useState } from 'react'
import { getSummary, type Summary } from '@entities/summary'
import { errorMessage, type RequestState } from '@shared/api'
import { thisMonth } from './rows'

/** This month's summary (the amount column); `reload` after a change moves money between categories. */
export function useMonthSummary() {
  const [summary, setSummary] = useState<RequestState<Summary>>({ status: 'loading', data: null, error: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    const { startDate, endDate } = thisMonth()
    getSummary({ startDate, endDate })
      .then((data) => !cancelled && setSummary({ status: 'ready', data, error: null }))
      .catch((error: unknown) => {
        console.error(error)
        if (!cancelled) setSummary((current) => ({ status: 'error', data: current.data, error: errorMessage(error) }))
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  return { summary, reload: useCallback(() => setAttempt((count) => count + 1), []) }
}
