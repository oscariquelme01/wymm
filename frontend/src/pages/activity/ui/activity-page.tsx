import { useEffect, type MouseEvent } from 'react'
import { useLocation } from 'react-router'
import { useCategoriesStore } from '@entities/category'
import { LoadError, Skeleton } from '@shared/ui'
import { isDesktop } from '../lib/media'
import { isReviewed, searchActivity } from '../model/activity'
import type { ActivityItem } from '../model/activity.schema'
import { queryKey, useActivityStore } from '../model/activity.store'
import { activityQuery, rangeLabel } from '../model/filters'
import { useActivityFilters } from '../model/use-activity-filters'
import { ActivityList, ActivityTable } from './activity-rows'
import { ActivityFilters, ActivitySearch } from './activity-filters'
import { TransactionDetails } from './transaction-details'

/**
 * Transactions for the filters in the URL (this month by default), newest first. Phone: a list by day; tablet and desktop: a table. A
 * reviewed row opens its details (a page; desktop: a drawer over the table), an unreviewed one
 * Catch up at that item.
 */
export function ActivityPage() {
  const [filters, setFilters] = useActivityFilters()
  const { search } = useLocation()
  const items = useActivityStore((state) => state.items)
  const loadedKey = useActivityStore((state) => state.loadedKey)
  const setListSearch = useActivityStore((state) => state.setListSearch)
  const selectedId = useActivityStore((state) => state.selectedId)
  const load = useActivityStore((state) => state.load)
  const select = useActivityStore((state) => state.select)
  const categories = useCategoriesStore((state) => state.categories.data) ?? []
  const loadCategories = useCategoriesStore((state) => state.loadCategories)

  useEffect(() => {
    void loadCategories()
  }, [loadCategories])

  // The server's filters: a new query when one of them changes (not the search).
  const query = activityQuery(filters)
  const key = queryKey(query)
  useEffect(() => {
    // From the key, so the effect runs when the query's contents change, not its identity.
    void load(JSON.parse(key) as typeof query)
  }, [key, load])

  useEffect(() => {
    setListSearch(search)
  }, [search, setListSearch])

  const all = loadedKey === key ? items.data : null
  const shown = all ? searchActivity(all, filters.q) : null
  const selected = all?.find((item) => item.id === selectedId) ?? null

  const onOpen = (item: ActivityItem, event: MouseEvent) => {
    if (!isReviewed(item) || !isDesktop()) return
    event.preventDefault()
    select(item.id === selectedId ? null : item.id)
  }

  // Nothing narrows the range: say the range is empty, not that nothing matches.
  const onlyRange = !filters.q && filters.type === 'all' && filters.min === null && filters.max === null && !filters.unreviewed
  const empty = all?.length === 0 && onlyRange ? `No transactions in ${rangeLabel(filters)}.` : 'Nothing matches these filters.'

  return (
    <main className="flex flex-col pb-6 md:gap-7 md:px-8 md:pt-7 md:pb-8 xl:min-h-full xl:gap-0 xl:p-0">
      <header className="flex flex-col gap-3 px-5 pt-[22px] pb-2 md:gap-3.5 md:p-0 xl:min-h-[52px] xl:flex-row xl:flex-wrap xl:items-center xl:justify-between xl:border-b xl:border-border xl:px-5 xl:py-2">
        <h1 className="m-0 text-[17px] leading-[22px] font-semibold md:text-[22px] md:leading-7 md:tracking-[-0.02em] xl:text-[15px] xl:leading-5 xl:tracking-normal">
          Activity
        </h1>
        <ActivitySearch filters={filters} onChange={setFilters} />
        {/* Phone: one row that scrolls sideways; tablet: wraps. */}
        <ActivityFilters
          filters={filters}
          onChange={setFilters}
          className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] *:flex-none md:mx-0 md:flex-wrap md:px-0 xl:hidden"
        />
      </header>
      <ActivityFilters filters={filters} onChange={setFilters} compact className="hidden flex-wrap border-b border-border px-5 py-2.5 xl:flex" />

      <div className="relative flex-1 px-5 md:px-0 xl:overflow-clip">
        {items.status === 'error' && !all
          ? <LoadError message="Couldn’t load your transactions." onRetry={() => void load(query)} className="py-4 xl:px-5" />
          : !shown
            ? <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-3 py-4 xl:px-5"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-2/3" /></div>
            : shown.length === 0
              ? <p className="m-0 py-6 text-sm text-muted-foreground xl:px-5">{empty}</p>
              : (
                <>
                  <ActivityList items={shown} categories={categories} />
                  <ActivityTable items={shown} categories={categories} selectedId={selected?.id ?? null} onOpen={onOpen} />
                </>
              )}

        {selected && (
          <section
            aria-label="Transaction details"
            className="absolute inset-y-0 right-0 z-10 hidden w-[340px] max-w-full border-l border-border-control bg-surface shadow-[-16px_0_32px_rgb(0_0_0/0.4)] xl:block"
          >
            {/* Stays in view while the table scrolls under it. */}
            <div className="sticky top-[env(safe-area-inset-top)] max-h-[calc(100dvh-env(safe-area-inset-top))] overflow-y-auto px-5 pt-3 pb-5">
              <TransactionDetails
                key={selected.id}
                item={selected}
                categories={categories}
                variant="drawer"
                onClose={() => select(null)}
                onShow={(id) => select(id)}
              />
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
