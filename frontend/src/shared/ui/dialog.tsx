import type { ReactNode } from 'react'
import { Dialog as RadixDialog } from 'radix-ui'

type DialogProps = {
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

/** A modal over a dimmed page: title and Close on top, 440px at most, focus kept inside. */
export function Dialog({ title, open, onOpenChange, children }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed top-24 left-1/2 z-50 flex max-h-[calc(100dvh-120px)] w-[calc(100%-40px)] max-w-[440px] -translate-x-1/2 flex-col overflow-y-auto rounded-2xl border border-border-control bg-surface px-5 pt-3 pb-5 outline-none"
        >
          <div className="-mr-2.5 flex items-center justify-between">
            <RadixDialog.Title className="m-0 text-[17px] leading-[22px] font-semibold">{title}</RadixDialog.Title>
            <RadixDialog.Close className="h-11 px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">Close</RadixDialog.Close>
          </div>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
