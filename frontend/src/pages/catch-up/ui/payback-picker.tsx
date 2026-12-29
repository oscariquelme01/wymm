import { formatMoney } from '@shared/lib/format-money'
import { BackIcon, LoadError, SearchIcon, Skeleton } from '@shared/ui'
import { formatDay } from '@shared/lib/format-date'
import type { Draft } from '../model/card'
import type { CatchUpItem, PaybackCandidate } from '../model/catch-up.schema'
import { usePaybackCandidates } from '../model/use-payback-candidates'
import { CandidateButton } from './candidate-button'
import { PaybackReceipt } from './payback-receipt'

type PaybackPickerProps = {
  item: CatchUpItem
  draft: Draft
  onChange: (patch: Partial<Draft>) => void
  onBack: () => void
}

const paybackInfo = (candidate: PaybackCandidate) => {
  const day = formatDay(candidate.date)
  if (!candidate.paybacks) return day
  return `${day}, ${candidate.paybacks} ${candidate.paybacks === 1 ? 'payback' : 'paybacks'} so far`
}

/** "Pays back an expense": recent expenses (newest first) and a search; the one picked, as a receipt. */
export function PaybackPicker({ item, draft, onChange, onBack }: PaybackPickerProps) {
  const query = draft.paybackQuery ?? ''
  const { status, candidates, retry } = usePaybackCandidates(item.id, query)
  const picked = draft.payback ?? null

  return (
    <div className="flex flex-col gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[22px] leading-7 font-semibold tracking-[-0.01em] md:text-[26px] md:leading-8">Pays back an expense</span>
        <button type="button" onClick={onBack} className="-mr-2 flex h-11 items-center gap-1 px-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <BackIcon width={16} height={16} />
          Back
        </button>
      </div>
      <label className="flex h-11 items-center gap-2.5 rounded-md border border-border-input bg-background px-3 text-base leading-5 font-medium focus-within:border-foreground">
        <SearchIcon width={18} height={18} className="flex-none text-muted-foreground" />
        <input
          type="search"
          aria-label="Search your expenses"
          placeholder="Search your expenses"
          value={query}
          onChange={(event) => onChange({ paybackQuery: event.target.value })}
          className="min-w-0 flex-1 border-0 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div className="flex flex-col gap-1.5" aria-busy={status === 'loading'}>
        {candidates.map((candidate) => {
          const selected = picked?.transactionId === candidate.transactionId
          return (
            <CandidateButton
              key={candidate.transactionId}
              name={candidate.name}
              info={paybackInfo(candidate)}
              amount={formatMoney(candidate.amount)}
              selected={selected}
              onClick={() => onChange({ payback: selected ? null : candidate })}
            />
          )
        })}
        {status === 'loading' && candidates.length === 0 && <Skeleton className="h-[50px] w-full rounded-md" />}
        {status === 'ready' && candidates.length === 0 && <p className="m-0 text-sm text-muted-foreground">No expenses match that.</p>}
        {status === 'error' && <LoadError message="Couldn’t load your expenses." onRetry={retry} />}
      </div>
      {picked && <PaybackReceipt expense={picked} inflow={item.amount} date={item.date} />}
    </div>
  )
}
