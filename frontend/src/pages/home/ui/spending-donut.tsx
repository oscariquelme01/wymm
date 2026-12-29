import { useCategoriesStore } from '@entities/category'
import { formatMoney } from '@shared/lib/format-money'
import { LoadError, Skeleton } from '@shared/ui'
import { useHomeStore } from '../model/home.store'
import { periodName } from '../model/period'
import { donutSegments, spendingByRoot, type CategorySpending } from '../model/spending-by-category'

/** Spending per root category for the period: a donut and its legend. */
export function SpendingByCategory() {
  const summary = useHomeStore((state) => state.summary)
  const categories = useCategoriesStore((state) => state.categories)
  const loadCategories = useCategoriesStore((state) => state.loadCategories)
  const period = useHomeStore((state) => state.period)
  const load = useHomeStore((state) => state.load)

  const heading = <h2 className="text-[15px] leading-5 font-semibold">Spending by category</h2>

  if (summary.status === 'error' || categories.status === 'error') {
    return <section className="flex flex-col gap-5">{heading}<LoadError message="Couldn't load spending by category." onRetry={() => { void load(); void loadCategories() }} /></section>
  }
  if (summary.status !== 'ready' || categories.status !== 'ready') {
    return <section className="flex flex-col gap-5">{heading}<Skeleton className="size-[190px] self-center rounded-full" /></section>
  }

  const items = spendingByRoot(summary.data, categories.data)
  const name = periodName(period)

  return (
    <section className="flex flex-col gap-5">
      {heading}
      {items.length === 0
        ? <p className="text-sm text-muted-foreground">No spending in {name} yet.</p>
        : (
          <div className="flex flex-col items-center gap-5 md:flex-row md:gap-10 xl:flex-col xl:gap-5">
            <Donut items={items} periodName={name} />
            <ul className="flex w-full min-w-0 flex-col md:flex-1 xl:flex-none">
              {items.map((item) => (
                <li key={item.categoryId} className="flex min-h-8 items-center gap-2.5 text-sm">
                  <span aria-hidden="true" className="size-[9px] flex-none rounded-[2px]" style={{ background: item.color }} />
                  <span className="flex-1">{item.name}</span>
                  <span>{formatMoney(item.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
    </section>
  )
}

// 100 / 2π: the circumference is 100, as `donutSegments` expects.
const RADIUS = 15.915

function Donut({ items, periodName }: { items: CategorySpending[]; periodName: string }) {
  const total = items.reduce((sum, item) => sum + item.amount, 0)
  const largest = items[0]!
  const segments = donutSegments(items)

  const label = `Spending by category in ${periodName}. ${largest.name.replace('&', 'and')} is the largest at ${Math.round((largest.amount / total) * 100)} percent.`

  return (
    <svg role="img" aria-label={label} viewBox="0 0 42 42" className="size-[190px] flex-none md:size-[210px] xl:size-[220px]">
      {segments.map(({ item, length, offset }) => (
        <circle
          key={item.categoryId}
          cx="21"
          cy="21"
          r={RADIUS}
          fill="none"
          stroke={item.color}
          strokeWidth="5.5"
          strokeDasharray={`${length} ${100 - length}`}
          strokeDashoffset={offset}
        />
      ))}
    </svg>
  )
}
