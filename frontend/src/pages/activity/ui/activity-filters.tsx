import { useId, useState, type ComponentProps, type FormEvent } from 'react'
import { cn } from '@shared/lib/cn'
import { CheckIcon, ChevronDownIcon, chipClassName, Popover, SearchIcon, SegmentedControl } from '@shared/ui'
import {
  amountLabel, defaultFilters, isDefault, matchingPreset, parseAmount, presetRange, presets, rangeLabel, searchPlaceholder,
  type ActivityFilters as Filters, type TypeFilter,
} from '../model/filters'

type FiltersProps = {
  filters: Filters
  onChange: (patch: Partial<Filters>) => void
}

/** "Search December": by name or bank text, over what the other filters found. */
export function ActivitySearch({ filters, onChange }: FiltersProps) {
  return (
    <label
      className={cn(
        'flex h-11 items-center gap-2.5 rounded-lg border border-border-control bg-surface-sunken px-3 text-muted-foreground',
        'xl:h-8 xl:w-[280px] xl:max-w-full xl:rounded-sm',
      )}
    >
      <SearchIcon width={18} height={18} className="flex-none" />
      <input
        type="search"
        aria-label="Search transactions"
        placeholder={searchPlaceholder(filters)}
        value={filters.q}
        onChange={(event) => onChange({ q: event.target.value })}
        className="min-w-0 flex-1 border-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground xl:text-[13px]"
      />
    </label>
  )
}

const types: readonly { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'out', label: 'Expenses' },
  { value: 'in', label: 'Income' },
]

/** Date range, type, amount and Unreviewed; "Clear filters" once any differs from the defaults. */
export function ActivityFilters({ filters, onChange, compact = false, className }: FiltersProps & { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <DateRangeFilter filters={filters} onChange={onChange} />
      <SegmentedControl label="Type" options={types} value={filters.type} onChange={(type) => onChange({ type })} size={compact ? 'sm' : 'md'} className="flex-none" />
      <AmountFilter filters={filters} onChange={onChange} />
      <button
        type="button"
        aria-pressed={filters.unreviewed}
        onClick={() => onChange({ unreviewed: !filters.unreviewed })}
        className={cn(chipClassName, 'px-3', filters.unreviewed && 'border-foreground bg-foreground text-background')}
      >
        Unreviewed
      </button>
      {!isDefault(filters) && (
        <button
          type="button"
          onClick={() => onChange(defaultFilters())}
          className="h-10 flex-none px-2 text-sm font-medium whitespace-nowrap text-muted-foreground underline-offset-4 hover:text-foreground hover:underline xl:h-8 xl:text-[13px]"
        >
          Clear filters
        </button>
      )}
    </div>
  )
}

const panelButton = 'flex h-10 w-full items-center justify-between gap-2 rounded-sm px-2.5 text-left hover:bg-divider'
const fieldClass = 'h-10 w-full min-w-0 rounded-md border border-border-input bg-background px-2.5 text-base text-foreground outline-none focus:border-foreground [color-scheme:dark]'
const applyClass = 'flex h-9 items-center rounded-[8px] bg-accent px-4 text-[13px] font-medium text-accent-foreground'
const secondaryClass = 'flex h-9 items-center rounded-[8px] border border-border-input px-3 text-[13px] font-medium'

function Chip({ label, active, ...props }: { label: string; active: boolean } & ComponentProps<'button'>) {
  return (
    <button type="button" {...props} className={cn(chipClassName, active && 'border-foreground')}>
      {label}
      <ChevronDownIcon width={15} height={15} className="flex-none text-muted-foreground" />
    </button>
  )
}

function DateRangeFilter({ filters, onChange }: FiltersProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const [from, setFrom] = useState(filters.from)
  const [to, setTo] = useState(filters.to)
  const [error, setError] = useState<string | null>(null)
  const preset = matchingPreset(filters)

  const onOpenChange = (next: boolean) => {
    if (next) {
      setCustom(!preset)
      setFrom(filters.from)
      setTo(filters.to)
      setError(null)
    }
    setOpen(next)
  }

  const apply = (event: FormEvent) => {
    event.preventDefault()
    if (!from || !to) return setError('Choose both dates.')
    if (from > to) return setError('From must be on or before To.')
    onChange({ from, to })
    setOpen(false)
  }

  return (
    <Popover
      label="Date range"
      open={open}
      onOpenChange={onOpenChange}
      trigger={<Chip label={rangeLabel(filters)} active={preset !== 'this-month'} aria-label={`Date range: ${rangeLabel(filters)}`} />}
    >
      <div className="flex flex-col">
        {presets.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={!custom && preset === option.value}
            onClick={() => {
              onChange(presetRange(option.value))
              setOpen(false)
            }}
            className={panelButton}
          >
            {option.label}
            {!custom && preset === option.value && <CheckIcon width={15} height={15} className="text-positive" />}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)} className={panelButton}>
          Custom
          {custom && <CheckIcon width={15} height={15} className="text-positive" />}
        </button>
      </div>
      {custom && (
        <form onSubmit={apply} className="flex flex-col gap-2.5 border-t border-border-control pt-3">
          {/* Stacked: native date fields need more room than half the panel. */}
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-from`} className="flex flex-col gap-1 text-[13px] text-muted-foreground">
              From
              <input id={`${id}-from`} type="date" value={from} onChange={(event) => setFrom(event.target.value)} className={fieldClass} />
            </label>
            <label htmlFor={`${id}-to`} className="flex flex-col gap-1 text-[13px] text-muted-foreground">
              To
              <input id={`${id}-to`} type="date" value={to} onChange={(event) => setTo(event.target.value)} className={fieldClass} />
            </label>
          </div>
          {error && <p role="alert" className="m-0 text-[13px] text-critical">{error}</p>}
          <div className="flex justify-end">
            <button type="submit" className={applyClass}>Apply</button>
          </div>
        </form>
      )}
    </Popover>
  )
}

function AmountFilter({ filters, onChange }: FiltersProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [error, setError] = useState<string | null>(null)
  const label = amountLabel(filters.min, filters.max)

  const onOpenChange = (next: boolean) => {
    if (next) {
      setMin(filters.min === null ? '' : String(filters.min))
      setMax(filters.max === null ? '' : String(filters.max))
      setError(null)
    }
    setOpen(next)
  }

  const apply = (event: FormEvent) => {
    event.preventDefault()
    const low = parseAmount(min)
    const high = parseAmount(max)
    if (Number.isNaN(low) || Number.isNaN(high)) return setError('Enter amounts like 20 or 19,99.')
    if (low !== null && high !== null && low > high) return setError('Min can’t be more than max.')
    onChange({ min: low, max: high })
    setOpen(false)
  }

  return (
    <Popover
      label="Amount"
      open={open}
      onOpenChange={onOpenChange}
      trigger={<Chip label={label ?? 'Amount'} active={label !== null} aria-label={label ? `Amount: ${label}` : 'Amount'} />}
    >
      <form onSubmit={apply} className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2">
          <label htmlFor={`${id}-min`} className="flex flex-col gap-1 text-[13px] text-muted-foreground">
            Min €
            <input id={`${id}-min`} inputMode="decimal" autoComplete="off" value={min} onChange={(event) => setMin(event.target.value)} className={fieldClass} />
          </label>
          <label htmlFor={`${id}-max`} className="flex flex-col gap-1 text-[13px] text-muted-foreground">
            Max €
            <input id={`${id}-max`} inputMode="decimal" autoComplete="off" value={max} onChange={(event) => setMax(event.target.value)} className={fieldClass} />
          </label>
        </div>
        {error && <p role="alert" className="m-0 text-[13px] text-critical">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              onChange({ min: null, max: null })
              setOpen(false)
            }}
            className={secondaryClass}
          >
            Clear
          </button>
          <button type="submit" className={applyClass}>Apply</button>
        </div>
      </form>
    </Popover>
  )
}
