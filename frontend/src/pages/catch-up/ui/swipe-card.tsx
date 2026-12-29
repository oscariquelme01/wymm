import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

type SwipeCardProps = {
  /** Swipe right files it; otherwise the card nudges and snaps back. */
  ready: boolean
  /** Swiped right (when ready). `false` if nothing happened, so the card comes back. */
  onConfirm: () => boolean
  onLater: () => void
  /** Bumped by the page when → / Enter can't confirm: the card nudges. */
  nudge: number
  /** Another card waits behind this one. */
  more: boolean
  children: ReactNode
}

type Drag = { pointerId: number; x0: number; y0: number; t0: number; horizontal: boolean | null }

const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** "Not yet": a short shake (none with reduced motion). */
function shake(element: HTMLElement | null) {
  if (!element || reducedMotion() || typeof element.animate !== 'function') return
  element.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }],
    { duration: 320, easing: 'ease-out' },
  )
}

const FLY_MS = 180
const SLOP = 10
/** px/ms: a flick this fast counts even if it's short. */
const FLING = 0.6
/** px: a flick shorter than this is a twitch, not a decision. */
const FLING_MIN = 40

/**
 * The card on top of the deck. On touch (and pen), it follows the finger with a slight tilt: past
 * 30% of its width, or flung, right files it and left puts it off; short of that it snaps back.
 * Vertical drags scroll the page. With reduced motion nothing moves; only the tint shows.
 */
export function SwipeCard({ ready, onConfirm, onLater, nudge, more, children }: SwipeCardProps) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [leaving, setLeaving] = useState<'left' | 'right' | null>(null)
  const [width, setWidth] = useState(320)

  // A nudge from the page (→ / Enter on a card that isn't ready).
  const lastNudge = useRef(nudge)
  useEffect(() => {
    if (nudge === lastNudge.current) return
    lastNudge.current = nudge
    shake(ref.current)
  }, [nudge])

  const reset = () => {
    drag.current = null
    setDragging(false)
    setDx(0)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' || leaving) return
    if ((event.target as Element).closest('input, textarea, select, [role="listbox"]')) return
    drag.current = { pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, t0: event.timeStamp, horizontal: null }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const moveX = event.clientX - current.x0
    const moveY = event.clientY - current.y0
    if (current.horizontal === null) {
      if (Math.abs(moveX) > SLOP && Math.abs(moveX) > Math.abs(moveY)) {
        current.horizontal = true
        setWidth(ref.current?.offsetWidth || 320)
        setDragging(true)
        ref.current?.setPointerCapture?.(event.pointerId)
      } else if (Math.abs(moveY) > SLOP) {
        current.horizontal = false
      }
    }
    if (current.horizontal) setDx(moveX)
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    if (!current.horizontal) {
      drag.current = null
      return
    }
    // The drag shouldn't also click whatever it started on. That click (if the browser sends one)
    // comes right after pointerup; later ones are real taps.
    suppressClick.current = true
    setTimeout(() => {
      suppressClick.current = false
    }, 0)
    const moveX = event.clientX - current.x0
    const speed = Math.abs(moveX) / Math.max(1, event.timeStamp - current.t0)
    const far = Math.abs(moveX) > width * 0.3 || (Math.abs(moveX) > FLING_MIN && speed > FLING)
    if (!far) return reset()

    const direction = moveX > 0 ? 'right' : 'left'
    if (direction === 'right' && !ready) {
      reset()
      shake(ref.current)
      return
    }
    drag.current = null
    setDragging(false)
    setLeaving(direction)
    const act = () => {
      const moved = direction === 'right' ? onConfirm() : (onLater(), true)
      if (!moved) {
        setLeaving(null)
        setDx(0)
      }
    }
    if (reducedMotion()) act()
    else setTimeout(act, FLY_MS)
  }

  const reduce = reducedMotion()
  const offset = leaving === 'right' ? 480 : leaving === 'left' ? -480 : dx
  const transform = reduce ? undefined : `translateX(${offset}px) rotate(${offset * 0.04}deg)`
  const strength = Math.min(1, Math.abs(offset) / (width * 0.3))
  const tint = offset > 0 ? (ready ? 'var(--color-positive)' : 'var(--color-accent)') : 'var(--color-muted-foreground)'

  return (
    <div className="relative">
      {more && (
        <div
          aria-hidden="true"
          className="absolute inset-x-4 -bottom-2.5 top-3 rounded-2xl border border-border-control bg-surface/60 md:inset-x-6"
        />
      )}
      <div
        ref={ref}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={reset}
        onClickCapture={(event) => {
          if (!suppressClick.current) return
          suppressClick.current = false
          event.stopPropagation()
          event.preventDefault()
        }}
        style={{
          transform,
          transition: dragging || reduce ? undefined : `transform ${FLY_MS}ms ease-out, opacity ${FLY_MS}ms ease-out`,
          opacity: leaving && !reduce ? 0 : 1,
        }}
        className="relative touch-pan-y motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200"
      >
        {children}
        {offset !== 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{
              background: `linear-gradient(${offset > 0 ? 'to left' : 'to right'}, ${tint}, transparent 45%)`,
              opacity: 0.35 * strength,
            }}
          />
        )}
      </div>
    </div>
  )
}
