import { CatchUpPill } from './catch-up-link'
import { ModeControl, PeriodMenu } from './period-controls'

/**
 * Phone: the period title (Monthly | Yearly sits above the totals). Tablet: also Monthly | Yearly.
 * Desktop: a bar with the title, the controls and the catch-up pill.
 */
export function HomeHeader() {
  return (
    <header className="-mb-4 flex min-h-11 items-center justify-between gap-3 pt-4 md:mb-0 md:pt-0 xl:min-h-[52px] xl:flex-wrap xl:border-b xl:border-border xl:px-5 xl:py-2">
      <div className="flex items-center gap-3">
        <h1 className="sr-only text-[15px] leading-5 font-semibold xl:not-sr-only">Home</h1>
        <ModeControl size="sm" className="hidden xl:flex" />
        <PeriodMenu />
      </div>
      <ModeControl size="md" className="hidden md:flex xl:hidden" />
      <CatchUpPill className="hidden xl:inline-flex" />
    </header>
  )
}
