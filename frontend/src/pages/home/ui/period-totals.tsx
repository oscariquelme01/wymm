import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { LoadError, Skeleton } from '@shared/ui'
import { useHomeStore } from '../model/home.store'

/** Income, expenses and net for the period (not the chart's selected bar). */
export function PeriodTotals() {
  const summary = useHomeStore((state) => state.summary)
  const load = useHomeStore((state) => state.load)

  if (summary.status === 'error') return <LoadError message="Couldn't load the totals." onRetry={() => void load()} />

  const data = summary.status === 'ready' ? summary.data : null
  return (
    <section aria-label="Totals" className="grid grid-cols-3 gap-3">
      <Stat label="Income" value={data?.income} />
      <Stat label="Expenses" value={data?.spending} />
      <Stat label="Net" value={data?.net} className={data && data.net < 0 ? 'text-outflow' : 'text-positive'} />
    </section>
  )
}

function Stat({ label, value, className }: { label: string; value: number | undefined; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn('text-lg leading-6 font-semibold tracking-[-0.025em] md:text-2xl md:leading-[30px] xl:text-[28px] xl:leading-[34px]', className)}>
        {value === undefined ? <Skeleton className="h-6 w-24" /> : formatMoney(value)}
      </span>
    </div>
  )
}
