import { useEffect, useState } from 'react'
import { listBanks, type Bank } from '@entities/account'
import { errorMessage, type RequestState } from '@shared/api'

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Banks whose name contains `query`, case and accents ignored. */
export function filterBanks(banks: readonly Bank[], query: string): Bank[] {
  const words = fold(query.trim())
  return banks.filter((bank) => fold(bank.name).includes(words))
}

export const DEFAULT_COUNTRY = 'ES'

/** Where a bank can be connected from, by ISO 3166 alpha-2 code. */
export const countryCodes = ['ES', 'PT', 'FR', 'DE', 'IT', 'NL', 'BE', 'IE', 'AT', 'FI'] as const

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

/** `Spain` for `ES`. */
export const countryName = (code: string) => regionNames.of(code) ?? code

type Result = { country: string; attempt: number } & ({ data: Bank[]; error: null } | { data: null; error: string })

/**
 * The banks for `country`: asked for as soon as the manager opens (the upstream call can be slow),
 * and again when the country changes. An answer for another country never shows.
 */
export function useBanks(country: string) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    let cancelled = false
    listBanks(country)
      .then((data) => !cancelled && setResult({ country, attempt, data, error: null }))
      .catch((error: unknown) => {
        console.error(error)
        if (!cancelled) setResult({ country, attempt, data: null, error: errorMessage(error) })
      })
    return () => {
      cancelled = true
    }
  }, [country, attempt])

  const current = result?.country === country && result.attempt === attempt ? result : null
  const banks: RequestState<Bank[]> = !current
    ? { status: 'loading', data: null, error: null }
    : current.error === null ? { status: 'ready', data: current.data, error: null } : { status: 'error', data: null, error: current.error }

  return { banks, retry: () => setAttempt((count) => count + 1) }
}
