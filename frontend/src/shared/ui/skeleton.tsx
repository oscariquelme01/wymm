import { cn } from '@shared/lib/cn'

/** A placeholder block while data loads. Give it the size of what it stands for. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block animate-pulse rounded-sm bg-divider', className)} />
}
