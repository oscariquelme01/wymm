import { cn } from '@shared/lib/cn'

type LoadErrorProps = {
  /** What didn't load: "Couldn't load your accounts." */
  message: string
  onRetry: () => void
  className?: string
}

export function LoadError({ message, onRetry, className }: LoadErrorProps) {
  return (
    <div role="alert" className={cn('flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground', className)}>
      <span>{message}</span>
      <button type="button" onClick={onRetry} className="h-11 font-medium text-foreground underline-offset-4 hover:underline">
        Try again
      </button>
    </div>
  )
}
