import { useShallow } from 'zustand/react/shallow'
import { cn } from '@shared/lib/cn'
import { ChevronDownIcon, Menu, SegmentedControl } from '@shared/ui'
import { useHomeStore } from '../model/home.store'
import { parsePeriodKey, periodKey, periodName, recentMonths, type PeriodMode } from '../model/period'

const modes = [
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
] as const satisfies readonly { value: PeriodMode; label: string }[]

export function ModeControl({ size, className }: { size: 'sm' | 'md' | 'lg'; className?: string }) {
  const mode = useHomeStore((state) => state.period.mode)
  const setMode = useHomeStore((state) => state.setMode)
  return <SegmentedControl label="Period" options={modes} value={mode} onChange={setMode} size={size} className={className} />
}

/** `December ▾`: a title on phone and tablet, a chip on desktop. */
export function PeriodMenu() {
  const { period, setPeriod, yearly } = useHomeStore(useShallow((state) => ({
    period: state.period,
    setPeriod: state.setPeriod,
    yearly: state.yearly.data,
  })))

  const options = period.mode === 'month'
    ? recentMonths().map((month) => ({ value: periodKey(month), label: periodName(month) }))
    : yearOptions(yearly?.map((point) => Number(point.date.slice(0, 4))) ?? [])

  // A period older than the list (none yet) still shows its name.
  const value = periodKey(period)
  const withCurrent = options.some((option) => option.value === value) ? options : [{ value, label: periodName(period) }, ...options]

  return (
    <Menu
      label="Period"
      options={withCurrent}
      value={value}
      onChange={(key) => setPeriod(parsePeriodKey(key))}
      triggerClassName={cn(
        'inline-flex h-11 items-center gap-1.5 text-[17px] leading-5 font-semibold md:text-[22px]',
        'xl:h-8 xl:rounded-sm xl:border xl:border-border-control xl:pr-2.5 xl:pl-3 xl:text-[13px] xl:font-medium',
      )}
      trigger={(selected) => (
        <>
          {selected}
          <ChevronDownIcon width={15} height={15} className="flex-none text-muted-foreground" />
        </>
      )}
    />
  )
}

function yearOptions(yearsWithData: number[]) {
  const thisYear = new Date().getFullYear()
  const first = Math.min(thisYear, ...yearsWithData)
  return Array.from({ length: thisYear - first + 1 }, (_, index) => {
    const year = String(thisYear - index)
    return { value: year, label: year }
  })
}
