import { cn } from '@shared/lib/cn'

type CardActionsProps = {
  label: string
  ready: boolean
  error: string | null
  onLater: () => void
  onPrimary: () => void
}

/** Later and the primary action: a bar above the tab bar on phones, under the card from tablet up. */
export function CardActions({ label, ready, error, onLater, onPrimary }: CardActionsProps) {
  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-[max(79px,calc(57px+env(safe-area-inset-bottom)))] z-30 flex flex-col gap-2 border-t border-divider bg-background px-5 py-2.5',
        'md:static md:border-0 md:bg-transparent md:p-0',
      )}
    >
      {error && <p role="alert" className="m-0 text-sm text-critical">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onLater}
          aria-keyshortcuts="ArrowLeft"
          className="h-12 rounded-xl border border-border-control bg-background px-5 font-medium"
        >
          Later
        </button>
        <button
          type="button"
          onClick={onPrimary}
          disabled={!ready}
          aria-keyshortcuts="ArrowRight Enter"
          className="h-12 flex-1 rounded-xl bg-accent font-medium text-accent-foreground disabled:opacity-40"
        >
          {label}
        </button>
      </div>
    </div>
  )
}
