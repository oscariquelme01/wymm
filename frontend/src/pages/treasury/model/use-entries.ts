import { useCallback, useEffect, useState } from 'react'
import { listTreasuryEntries, type TreasuryEntry } from '@entities/treasury'
import { errorMessage } from '@shared/api'

const PAGE = 20

type Entries = { items: TreasuryEntry[]; hasMore: boolean; loading: boolean; error: string | null }

/** The reserve history, 20 at a time: `more` adds the next page, `reload` starts over. */
export function useEntries() {
  const [entries, setEntries] = useState<Entries>({ items: [], hasMore: false, loading: true, error: null })
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    let cancelled = false
    listTreasuryEntries({ limit: PAGE })
      .then((page) => !cancelled && setEntries({ items: page.items, hasMore: page.hasMore, loading: false, error: null }))
      .catch((error: unknown) => {
        console.error(error)
        if (!cancelled) setEntries((current) => ({ ...current, loading: false, error: errorMessage(error) }))
      })
    return () => {
      cancelled = true
    }
  }, [generation])

  const more = async () => {
    const last = entries.items.at(-1)
    if (!last || entries.loading) return
    setEntries((current) => ({ ...current, loading: true, error: null }))
    try {
      const page = await listTreasuryEntries({ limit: PAGE, before: last.id })
      setEntries((current) => ({ items: [...current.items, ...page.items], hasMore: page.hasMore, loading: false, error: null }))
    } catch (error) {
      console.error(error)
      setEntries((current) => ({ ...current, loading: false, error: errorMessage(error) }))
    }
  }

  const reload = useCallback(() => {
    setEntries((current) => ({ ...current, loading: true }))
    setGeneration((count) => count + 1)
  }, [])

  return { entries, more, reload }
}
