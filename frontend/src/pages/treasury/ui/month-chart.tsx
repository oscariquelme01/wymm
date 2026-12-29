import { useState } from 'react'
import type { TreasuryMonth } from '@entities/treasury'
import { cn } from '@shared/lib/cn'
import { formatMoneyCompact, formatMoneyWhole } from '@shared/lib/format-money'
import { niceAxisTop } from '@shared/lib/nice-axis'
import { monthColumns } from '../model/bars'
import { Swatch } from './stacked-bar'

const ticks = [1, 2, 3] as const
const chartHeight = 'h-[150px] md:h-[200px]'

/** This year by month, Jan–Dec: what was kept, the IRPF and Autónomo, stacked. */
export function MonthChart({ year, months }: { year: number; months: readonly TreasuryMonth[] }) {
  const columns = monthColumns(year, months)
  const last = columns.findLastIndex((column) => column.data)
  const [selected, setSelected] = useState(Math.max(0, last))
  const column = columns[selected]
  const stackOf = (data: NonNullable<(typeof columns)[number]['data']>) => Math.max(0, data.kept) + Math.max(0, data.irpf) + data.autonomo
  const top = niceAxisTop(Math.max(0, ...columns.map((entry) => (entry.data ? stackOf(entry.data) : 0))))
  const height = (value: number) => `${Math.min(100, (Math.max(0, value) / top) * 100)}%`

  return (
    <section aria-labelledby="by-month" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1.5">
        <h2 id="by-month" className="m-0 text-[15px] leading-5 font-semibold">By month</h2>
        {column?.data && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px]" aria-live="polite">
            <span className="text-muted-foreground">{column.label}</span>
            <span className="inline-flex items-center gap-1.5"><Swatch segment="kept" />Kept {formatMoneyWhole(column.data.kept)}</span>
            <span className="inline-flex items-center gap-1.5"><Swatch segment="irpf" />IRPF {formatMoneyWhole(column.data.irpf)}</span>
            <span className="inline-flex items-center gap-1.5"><Swatch segment="autonomo" />Autónomo {formatMoneyWhole(column.data.autonomo)}</span>
          </div>
        )}
      </div>

      <div className="flex gap-2.5">
        <div className={cn('relative w-8 flex-none text-xs leading-4 text-muted-foreground', chartHeight)}>
          <span className="absolute right-0 bottom-0 translate-y-1/2">€0</span>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tick / 3) * 100}%` }}>
              {formatMoneyCompact((top / 3) * tick)}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 top-0', chartHeight)}>
            <span className="absolute inset-x-0 bottom-0 border-t border-border-input" />
            {ticks.map((tick) => (
              <span key={tick} className="absolute inset-x-0 border-t border-divider" style={{ bottom: `${(tick / 3) * 100}%` }} />
            ))}
          </div>

          <div className="relative flex">
            {columns.map((entry, index) => {
              const on = index === selected
              const labels = (
                <span className="w-full pt-[7px] pb-[5px] text-center">
                  <span className="md:hidden">{entry.label.charAt(0)}</span>
                  <span className="hidden md:inline">{entry.label}</span>
                </span>
              )
              if (!entry.data) {
                return (
                  <div key={entry.month} className="flex min-w-0 flex-1 flex-col text-xs leading-4 text-muted-foreground/50">
                    <span className={chartHeight} />
                    {labels}
                  </div>
                )
              }
              const { kept, irpf, autonomo } = entry.data
              return (
                <button
                  key={entry.month}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${entry.label}: earned ${formatMoneyWhole(entry.data.earned)}, kept ${formatMoneyWhole(kept)}, IRPF ${formatMoneyWhole(irpf)}, Autónomo ${formatMoneyWhole(autonomo)}`}
                  onClick={() => setSelected(index)}
                  onMouseEnter={() => setSelected(index)}
                  onFocus={() => setSelected(index)}
                  className={cn('flex min-w-0 flex-1 flex-col rounded-[6px] text-xs leading-4', on ? 'bg-divider text-foreground' : 'text-muted-foreground')}
                >
                  <span className={cn('flex w-full flex-col-reverse items-center gap-[2px]', chartHeight)}>
                    {[['kept', kept], ['irpf', irpf], ['autonomo', autonomo]].map(([key, value]) => Number(value) > 0 && (
                      <span
                        key={key}
                        className={cn('w-[56%] max-w-[44px] last:rounded-t-[2px]', key === 'kept' ? 'bg-positive' : key === 'irpf' ? 'bg-outflow' : 'bg-chart-5')}
                        style={{ height: height(Number(value)) }}
                      />
                    ))}
                  </span>
                  {labels}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
