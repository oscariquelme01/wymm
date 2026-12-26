import { Link } from 'react-router'
import { useCatchUpCountStore } from '@entities/catch-up'
import { routes } from '@shared/config'
import { cn } from '@shared/lib/cn'
import { ArrowRightIcon } from '@shared/ui'

const useCount = () => useCatchUpCountStore((state) => state.count.data ?? 0)

/** Phone and tablet: a banner. Hidden when there's nothing to review. */
export function CatchUpBanner({ className }: { className?: string }) {
  const count = useCount()
  if (!count) return null
  return (
    <Link to={routes.catchUp} className={cn('flex items-center gap-3.5 rounded-xl bg-accent px-4 py-3.5 text-accent-foreground', className)}>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="font-semibold">{count} to review</span>
        <span className="text-[13px] leading-[18px]">Not counted until you do</span>
      </span>
      <ArrowRightIcon className="flex-none" />
    </Link>
  )
}

/** Desktop: a pill in the header. */
export function CatchUpPill({ className }: { className?: string }) {
  const count = useCount()
  if (!count) return null
  return (
    <Link to={routes.catchUp} className={cn('inline-flex h-8 items-center gap-2 rounded-sm bg-accent px-3 text-[13px] font-medium text-accent-foreground', className)}>
      {count} to review
      <ArrowRightIcon width={15} height={15} />
    </Link>
  )
}
