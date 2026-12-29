import { cn } from '@shared/lib/cn'
import { Skeleton, UndoIcon } from '@shared/ui'

type CatchUpHeaderProps = {
  /** `null` while loading. */
  deck: { position: number; total: number; progress: number } | null
  canUndo: boolean
  onUndo: () => void
  className?: string
}

/** `Catch up  3 of 15`, a thin progress bar, and Undo. A bar across the panel on desktop. */
export function CatchUpHeader({ deck, canUndo, onUndo, className }: CatchUpHeaderProps) {
  return (
    <header className={cn('flex flex-col', className)}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h1 className="m-0 text-[17px] leading-[23px] font-semibold tracking-[-0.01em] md:text-[22px] md:leading-7 xl:text-[15px] xl:leading-[21px]">
            Catch up
          </h1>
          <span className="text-sm text-muted-foreground">
            {deck === null ? <Skeleton className="h-4 w-12" /> : deck.total ? `${deck.position} of ${deck.total}` : 'Nothing to review'}
          </span>
        </div>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-keyshortcuts="Z"
          className="flex h-11 items-center gap-1.5 px-2 text-sm leading-5 font-medium disabled:opacity-35"
        >
          <UndoIcon width={18} height={18} className="flex-none" />
          Undo
        </button>
      </div>
      <div
        role="progressbar"
        aria-label="Reviewed"
        aria-valuemin={0}
        aria-valuemax={deck?.total ?? 0}
        aria-valuenow={deck ? Math.round(deck.progress * deck.total) : 0}
        className="h-[3px] overflow-hidden rounded-full bg-divider"
      >
        <div
          className="h-full rounded-full bg-accent motion-safe:transition-[width] motion-safe:duration-300"
          style={{ width: `${(deck?.progress ?? 0) * 100}%` }}
        />
      </div>
    </header>
  )
}
