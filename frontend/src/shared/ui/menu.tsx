import type { ReactNode } from 'react'
import { DropdownMenu } from 'radix-ui'
import { cn } from '@shared/lib/cn'
import { chipClassName } from './chip'
import { CheckIcon, ChevronDownIcon } from './icons'

export type MenuOption<T extends string> = { value: T; label: string }

type MenuProps<T extends string> = {
  /** What the menu picks, for screen readers: "Period", "Account". */
  label: string
  options: readonly MenuOption<T>[]
  value: T
  onChange: (value: T) => void
  /** The trigger's look; `chip` by default. */
  trigger?: (selected: string) => ReactNode
  triggerClassName?: string
}

/** A chip with a chevron (`All accounts ▾`) that opens a list to pick one option from. */
export function Menu<T extends string>({ label, options, value, onChange, trigger, triggerClassName }: MenuProps<T>) {
  const selected = options.find((option) => option.value === value)?.label ?? ''
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`${label}: ${selected}`}
        className={cn(trigger ? undefined : chipClassName, triggerClassName)}
      >
        {trigger ? trigger(selected) : <>{selected}<ChevronDownIcon width={15} height={15} className="flex-none text-muted-foreground" /></>}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 max-h-[min(360px,var(--radix-dropdown-menu-content-available-height))] min-w-44 overflow-y-auto rounded-md border border-border-control bg-surface p-1 text-sm shadow-[0_8px_24px_rgb(0_0_0/0.4)]"
        >
          <DropdownMenu.RadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                value={option.value}
                className="flex h-9 cursor-default items-center gap-2 rounded-sm px-2.5 outline-none select-none data-highlighted:bg-divider"
              >
                <span className="flex-1">{option.label}</span>
                <DropdownMenu.ItemIndicator><CheckIcon width={15} height={15} className="text-positive" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
