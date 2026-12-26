import { cn } from '@shared/lib/cn'

type Option<T extends string> = { value: T; label: string }

type SegmentedControlProps<T extends string> = {
  label: string
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  /** `lg` 44 (phone), `md` 40 (tablet), `sm` 32 (desktop). */
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const outer = { sm: 'h-8 rounded-[8px] text-[13px]', md: 'h-10 rounded-lg text-sm', lg: 'h-11 rounded-lg text-sm' }
const inner = { sm: 'h-6 rounded-[5px]', md: 'h-8 rounded-sm', lg: 'h-9 rounded-sm' }

/** Buttons for one of a few options; the chosen one is white. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, size = 'lg', className }: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn('flex gap-0.5 border border-border-control p-[3px] leading-5 font-medium', outer[size], className)}>
      {options.map((option) => {
        const on = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn('flex-1 px-3', inner[size], on ? 'bg-foreground text-background' : 'text-foreground')}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
