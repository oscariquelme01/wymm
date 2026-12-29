import { cn } from '@shared/lib/cn'
import type { Segment, SegmentKey } from '../model/bars'

/** Each segment's colour, in bars, legends and the month chart alike. */
const segmentColors: Record<SegmentKey, string> = {
  available: 'bg-positive',
  vat: 'bg-accent',
  irpf: 'bg-outflow',
  kept: 'bg-positive',
  autonomo: 'bg-chart-5',
  paid: 'bg-chart-5',
  reserve: 'bg-accent/45',
}

type StackedBarProps = {
  segments: readonly Segment[]
  /** The whole bar in words, for screen readers. */
  label: string
  className?: string
}

/** A rounded bar split into segments 2px apart; what's left of the total stays as the track. */
export function StackedBar({ segments, label, className }: StackedBarProps) {
  const shown = segments.filter((segment) => segment.width > 0)
  const rest = Math.max(0, 1 - shown.reduce((sum, segment) => sum + segment.width, 0))
  return (
    <div role="img" aria-label={label} className={cn('flex h-[15px] w-full gap-[2px] overflow-hidden rounded-full bg-track', className)}>
      {shown.map((segment) => (
        <span key={segment.key} className={cn('h-full min-w-[3px]', segmentColors[segment.key])} style={{ flexGrow: segment.width, flexBasis: 0 }} />
      ))}
      {rest > 0.0005 && <span className="h-full" style={{ flexGrow: rest, flexBasis: 0 }} />}
    </div>
  )
}

export function Swatch({ segment }: { segment: SegmentKey }) {
  return <span aria-hidden="true" className={cn('size-2.5 flex-none rounded-[3px]', segmentColors[segment])} />
}
