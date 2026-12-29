import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import { useCategoriesStore } from '@entities/category'
import { useTreasuryStore } from '@entities/treasury'
import { cn } from '@shared/lib/cn'
import { LoadError, Skeleton } from '@shared/ui'
import { backToFront, primaryAction, type Draft } from '../model/card'
import { useCatchUpStore } from '../model/catch-up.store'
import { deckPosition, nextAfterCurrent, queueCounts, queuePhase, undoTarget } from '../model/queue'
import { CardActions } from './card-actions'
import { CatchUpCard } from './catch-up-card'
import { CatchUpHeader } from './catch-up-header'
import { AllCaughtUp, Paused } from './finish-states'
import { SwipeCard } from './swipe-card'
import { ShortcutHints } from './shortcut-hints'

/**
 * Catch up as a deck: one card at a time with the LLM's name and category. Swipe right or → / Enter
 * accepts it, swipe left or ← puts the card off, Z undoes, Esc closes.
 */
export function CatchUpPage() {
  const { items, queue, drafts, inFlight, actionError, load, updateDraft, resolve, later, undo, open, resume } = useCatchUpStore(useShallow((state) => state))
  const categoriesRequest = useCategoriesStore((state) => state.categories)
  const [searchParams] = useSearchParams()
  const requestedId = searchParams.get('item')

  // Set once the user has done something here: finish states then take focus.
  const [acted, setActed] = useState(false)
  const [nudge, setNudge] = useState(0)

  useEffect(() => {
    void load()
  }, [load])

  // `/catch-up?item=:id` brings that card to the front, if it's still waiting.
  const openedRequest = useRef<string | null>(null)
  useEffect(() => {
    if (!requestedId || items.status !== 'ready' || openedRequest.current === requestedId) return
    openedRequest.current = requestedId
    open(requestedId)
  }, [requestedId, items.status, open])

  const categories = categoriesRequest.data ?? []
  const rates = useTreasuryStore((state) => state.treasury.data?.rates)
  const phase = items.status === 'ready' || items.data ? queuePhase(queue) : null
  const item = phase === 'card' ? items.data?.find((entry) => entry.id === queue.currentId) ?? null : null
  const draft: Draft = item ? drafts[item.id] ?? {} : {}
  const primary = item ? primaryAction(item, draft, categories, rates) : null
  const target = undoTarget(queue)
  const canUndo = !!target && !inFlight[target.id]

  const fileWith = (next: Draft) => {
    setActed(true)
    return resolve(next)
  }
  const runPrimary = () => {
    if (primary?.draft) return fileWith(primary.draft)
    setNudge((count) => count + 1)
    return false
  }
  const doLater = () => {
    setActed(true)
    later()
  }
  const doUndo = () => {
    setActed(true)
    undo()
  }

  // Keys, on the whole page; typing in a field is left alone (Esc aside).
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const element = event.target instanceof Element ? event.target : null
    if (event.key === 'Escape') {
      if (!item) return
      if (draft.choice?.kind === 'payback') updateDraft(item.id, backToFront(draft))
      else if (draft.changing) updateDraft(item.id, { changing: false, choice: undefined })
      // Nothing open: leave the field being typed in, so the deck's keys work again.
      else if (element instanceof HTMLElement && element.closest('input, textarea')) element.blur()
      else return
      event.preventDefault()
      return
    }
    if (element?.closest('input, textarea, select, [contenteditable="true"]')) return
    if (event.key === 'z' || event.key === 'Z') {
      if (canUndo) doUndo()
      return
    }
    if (!item) return

    if (event.key === 'ArrowRight' || (event.key === 'Enter' && !element?.closest('button, a, [role="treeitem"]'))) {
      event.preventDefault()
      runPrimary()
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      doLater()
    }
  }
  const keyHandler = useRef(onKey)
  useEffect(() => {
    keyHandler.current = onKey
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandler.current(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const header = (
    <CatchUpHeader
      deck={phase ? deckPosition(queue) : null}
      canUndo={canUndo}
      onUndo={doUndo}
      className="pt-3 pr-3 pl-5 md:p-0 xl:border-b xl:border-border xl:px-5 xl:pt-1"
    />
  )

  if ((items.status === 'error' && !items.data) || (categoriesRequest.status === 'error' && !categoriesRequest.data)) {
    return (
      <main className="flex flex-col gap-4 md:gap-7 md:px-8 md:pt-7 md:pb-8 xl:min-h-full xl:gap-0 xl:p-0">
        {header}
        <LoadError message="Couldn’t load what’s waiting for review." onRetry={() => void load()} className="px-5 md:px-0 xl:px-8 xl:py-7" />
      </main>
    )
  }

  const error = actionError?.message ?? null

  return (
    <main className="flex flex-col md:gap-8 md:px-8 md:pt-7 md:pb-8 xl:min-h-full xl:gap-0 xl:p-0">
      {header}
      <div
        className={cn(
          'mx-auto flex w-full max-w-[560px] flex-col gap-4 px-5 pt-4 pb-4 md:gap-5 md:p-0 xl:max-w-[624px] xl:px-8 xl:py-12',
          // Room for the phone's Later / Confirm bar.
          item && 'pb-[88px] md:pb-0',
        )}
      >
        {!phase && <CardSkeleton />}

        {item && primary && (
          <>
            <SwipeCard key={item.id} ready={!!primary.draft} onConfirm={runPrimary} onLater={doLater} nudge={nudge} more={!!nextAfterCurrent(queue)}>
              <CatchUpCard
                item={item}
                draft={draft}
                categories={categories}
                onChange={(patch) => updateDraft(item.id, patch)}
                onConfirm={runPrimary}
              />
            </SwipeCard>
            <CardActions
              label={primary.label}
              ready={!!primary.draft}
              error={actionError?.id === item.id ? error : null}
              onLater={doLater}
              onPrimary={runPrimary}
            />
            <ShortcutHints canClose={draft.choice?.kind === 'payback' || !!draft.changing} />
          </>
        )}

        {phase === 'done' && <AllCaughtUp focus={acted} reviewed={queue.ids.filter((id) => queue.acts[id] === 'done').length} />}
        {phase === 'paused' && <Paused later={queueCounts(queue).later} onResume={() => { setActed(true); resume() }} focus={acted} />}
        {phase !== 'card' && error && <p role="alert" className="m-0 text-sm text-critical">{error}</p>}
      </div>
    </main>
  )
}

function CardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-4 rounded-2xl border border-border-control bg-surface p-5 md:p-7">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-7 w-56" />
    </div>
  )
}
