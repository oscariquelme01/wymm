import { useState } from 'react'
import { cn } from '@shared/lib/cn'
import { formatMoneyCompact, formatMoneyWhole } from '@shared/lib/format-money'
import { LoadError } from '@shared/ui'
import { monthlyBars, niceAxisTop, yearlyBars, type CashFlowBar } from '../model/cash-flow'
import { useHomeStore } from '../model/home.store'
import { periodKey } from '../model/period'

/** Money in and out per month (13, ending at the period) or per year. */
export function CashFlow() {
  const period = useHomeStore((state) => state.period)
  const series = useHomeStore((state) => (state.period.mode === 'month' ? state.monthly : state.yearly))
  const load = useHomeStore((state) => state.load)

  const points = series.data ?? []
  const bars = period.mode === 'month' ? monthlyBars(period, points) : yearlyBars(period, points)

  return (
    <section className="flex flex-col gap-5">
      {series.status === 'error'
        ? <><h2 className="text-[15px] leading-5 font-semibold">Cash flow</h2><LoadError message="Couldn't load the cash flow." onRetry={() => void load()} /></>
        // A new period starts with its bar selected again.
        : <BarChart key={periodKey(period)} bars={bars} />}
    </section>
  )
}

const ticks = [1, 2, 3] as const

function BarChart({ bars }: { bars: CashFlowBar[] }) {
  const [selected, setSelected] = useState(bars.length - 1)
  const bar = bars[selected] ?? bars[bars.length - 1]
  const top = niceAxisTop(Math.max(...bars.flatMap((entry) => [entry.income, entry.spending])))
  const height = (value: number) => `${Math.min(100, (value / top) * 100)}%`

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1.5">
        <h2 className="text-[15px] leading-5 font-semibold">Cash flow</h2>
        {bar && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px]" aria-live="polite">
            <span className="text-muted-foreground">{bar.name}</span>
            <span className="inline-flex items-center gap-1.5"><Swatch className="bg-positive" />In {formatMoneyWhole(bar.income)}</span>
            <span className="inline-flex items-center gap-1.5"><Swatch className="bg-outflow" />Out {formatMoneyWhole(bar.spending)}</span>
            <span className={bar.net < 0 ? 'text-outflow' : 'text-positive'}>Net {formatMoneyWhole(bar.net)}</span>
          </div>
        )}
      </div>

      <div className="flex gap-2.5">
        {/* Axis labels, aligned with the grid lines. */}
        <div className="relative h-[190px] w-8 flex-none text-xs leading-4 text-muted-foreground md:h-[240px] xl:h-[400px]">
          <span className="absolute right-0 bottom-0 translate-y-1/2">€0</span>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tick / 3) * 100}%` }}>
              {formatMoneyCompact((top / 3) * tick)}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[190px] md:h-[240px] xl:h-[400px]">
            <span className="absolute inset-x-0 bottom-0 border-t border-border-input" />
            {ticks.map((tick) => (
              <span key={tick} className="absolute inset-x-0 border-t border-divider" style={{ bottom: `${(tick / 3) * 100}%` }} />
            ))}
          </div>

          <div className="relative flex">
            {bars.map((entry, index) => {
              const on = index === selected
              return (
                <button
                  key={entry.key}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${entry.name}, income ${formatMoneyWhole(entry.income)}, expenses ${formatMoneyWhole(entry.spending)}`}
                  onClick={() => setSelected(index)}
                  onMouseEnter={() => setSelected(index)}
                  onFocus={() => setSelected(index)}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col rounded-[6px] text-xs leading-4',
                    on ? 'bg-divider text-foreground' : 'text-muted-foreground',
                  )}
                >
                  <span className="flex h-[190px] w-full items-end justify-center gap-0.5 md:h-[240px] xl:h-[400px]">
                    <span className="w-[32%] max-w-[72px] rounded-t-[2px] bg-positive" style={{ height: height(entry.income) }} />
                    <span className="w-[32%] max-w-[72px] rounded-t-[2px] bg-outflow" style={{ height: height(entry.spending) }} />
                  </span>
                  <span className="w-full pt-[7px] pb-[5px] text-center">
                    <span className="md:hidden">{entry.initial}</span>
                    <span className="hidden md:inline">{entry.label}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

function Swatch({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn('size-[9px] rounded-[2px]', className)} />
}
