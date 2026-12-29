import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { routes } from '@shared/config'
import { CheckIcon } from '@shared/ui'

const headingClass = 'm-0 text-[32px] leading-9 font-semibold tracking-[-0.03em] outline-none'
const primaryClass = 'flex h-11 items-center rounded-lg bg-accent px-4 font-medium text-accent-foreground'

/** Moves focus to the heading when the state appears after an action (not on first load). */
function useFocusOnShow(focus: boolean) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return ref
}

const monthName = () => new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date())

/** `You're all caught up`, how many were reviewed this session, and the way back to Home. */
export function AllCaughtUp({ focus, reviewed }: { focus: boolean; reviewed: number }) {
  const ref = useFocusOnShow(focus)
  return (
    <div className="flex flex-col items-start gap-3.5 py-12">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-positive text-accent-foreground">
        <CheckIcon width={28} height={28} />
      </span>
      <h2 ref={ref} tabIndex={-1} className={headingClass}>You’re all caught up</h2>
      <p className="m-0 text-muted-foreground">{reviewed ? `${reviewed} reviewed` : 'Go forth and enjoy your day'}</p>
      <Link to={routes.home} className={primaryClass}>See {monthName()}</Link>
    </div>
  )
}

export function Paused({ later, onResume, focus }: { later: number; onResume: () => void; focus: boolean }) {
  const ref = useFocusOnShow(focus)
  return (
    <div className="flex flex-col items-start gap-3.5 py-12">
      <h2 ref={ref} tabIndex={-1} className={headingClass}>That’s it for now</h2>
      <p className="m-0 text-muted-foreground">
        {later === 1 ? '1 is still waiting for you.' : `${later} are still waiting for you.`}
      </p>
      <button type="button" onClick={onResume} className={primaryClass}>Review them now</button>
    </div>
  )
}
