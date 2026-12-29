import type { ReactNode } from 'react'
import { Popover as RadixPopover } from 'radix-ui'
import { cn } from '@shared/lib/cn'

type PopoverProps = {
  /** The button that opens it (a chip, usually). */
  trigger: ReactNode
  /** What the panel is, for screen readers: "Date range". */
  label: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  className?: string
}

/** A small panel under a trigger, for a few inputs (radix Popover). Esc or a click outside closes it. */
export function Popover({ trigger, label, open, onOpenChange, children, className }: PopoverProps) {
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          aria-label={label}
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            'z-50 flex w-[min(300px,calc(100vw-24px))] flex-col gap-3 rounded-md border border-border-control bg-surface p-3 text-sm shadow-[0_8px_24px_rgb(0_0_0/0.4)] outline-none',
            className,
          )}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  )
}
