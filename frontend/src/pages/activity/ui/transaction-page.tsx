import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCategoriesStore } from '@entities/category'
import { routes } from '@shared/config'
import { BackIcon, LoadError, Skeleton } from '@shared/ui'
import { useActivityStore } from '../model/activity.store'
import { TransactionDetails } from './transaction-details'

/** `/activity/:id`: one item's details, as a page (phone and tablet; desktop uses the drawer). */
export function TransactionPage() {
  const { transactionId = '' } = useParams()
  const navigate = useNavigate()
  const listed = useActivityStore((state) => state.items.data?.find((item) => item.id === transactionId) ?? null)
  const detail = useActivityStore((state) => (state.detail?.id === transactionId ? state.detail.request : null))
  const listSearch = useActivityStore((state) => state.listSearch)
  const loadDetail = useActivityStore((state) => state.loadDetail)
  const categories = useCategoriesStore((state) => state.categories.data) ?? []
  const loadCategories = useCategoriesStore((state) => state.loadCategories)

  useEffect(() => {
    void loadCategories()
  }, [loadCategories])

  // Not in the list on screen (opened directly, or filtered out): ask for it.
  const inList = !!listed
  useEffect(() => {
    if (!inList) void loadDetail(transactionId)
  }, [inList, transactionId, loadDetail])

  const item = listed ?? detail?.data ?? null

  return (
    <main className="flex flex-col pb-6">
      <header className="flex items-center pt-3 pr-5 pl-2 md:px-6 md:pt-5">
        <Link to={routes.activity + listSearch} aria-label="Back to Activity" className="flex size-11 items-center justify-center">
          <BackIcon />
        </Link>
      </header>
      <div className="mx-auto flex w-full max-w-[560px] flex-col px-5 pt-3">
        {item
          ? (
            <TransactionDetails
              key={item.id}
              item={item}
              categories={categories}
              variant="page"
              onShow={(id) => navigate(routes.transaction(id), { replace: true })}
            />
          )
          : detail?.status === 'error'
            ? <LoadError message={detail.error} onRetry={() => void loadDetail(transactionId)} />
            : <Skeleton className="h-40 w-full" />}
      </div>
    </main>
  )
}
