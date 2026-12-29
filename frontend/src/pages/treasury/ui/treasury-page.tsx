import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { adjustReserve, entryTypeLabels, round2, taxLabels, useTreasuryStore, type Tax, type Treasury } from '@entities/treasury'
import { errorMessage } from '@shared/api'
import { routes } from '@shared/config'
import { cn } from '@shared/lib/cn'
import { formatDay } from '@shared/lib/format-date'
import { formatMoney } from '@shared/lib/format-money'
import { parseMoney } from '@shared/lib/parse-money'
import { LoadError, Skeleton } from '@shared/ui'
import { balanceBar, earnedBar, percent, vatBar, type Segment, type SegmentKey } from '../model/bars'
import { useEntries } from '../model/use-entries'
import { MonthChart } from './month-chart'
import { StackedBar, Swatch } from './stacked-bar'

/**
 * The Treasury account as money that's really the user's: the balance split into Available and
 * the VAT and IRPF reserves (adjustable), this year's earnings and taxes, by month, and the history.
 */
export function TreasuryPage() {
  const request = useTreasuryStore((state) => state.treasury)
  const loadTreasury = useTreasuryStore((state) => state.loadTreasury)
  const { entries, more, reload } = useEntries()

  useEffect(() => {
    // Catch up and Activity may have moved the reserves since it was last loaded.
    void loadTreasury({ force: true })
  }, [loadTreasury])

  const treasury = request.data

  return (
    <main className="flex flex-col xl:min-h-full">
      <header className="px-5 pt-[22px] pb-2 md:px-8 md:pt-7 xl:flex xl:min-h-[52px] xl:items-center xl:border-b xl:border-border xl:px-5 xl:py-2">
        <h1 className="m-0 text-[17px] leading-[22px] font-semibold md:text-[22px] md:leading-7 xl:text-[15px] xl:leading-5">Treasury</h1>
      </header>
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8 px-5 pt-2 pb-8 md:px-8 md:pt-4 xl:gap-10 xl:py-10">
        {!treasury && request.status === 'error' && <LoadError message="Couldn’t load your Treasury." onRetry={() => void loadTreasury({ force: true })} />}
        {!treasury && request.status !== 'error' && <Skeleton className="h-40 w-full" />}
        {treasury && !treasury.accountId && <NoTreasury />}
        {treasury?.accountId && (
          <>
            <div className="grid gap-8 md:grid-cols-2 md:gap-4">
              <Balance treasury={treasury} onAdjusted={reload} />
              <ThisYear treasury={treasury} />
            </div>
            <Card><MonthChart year={new Date().getFullYear()} months={treasury.year.months} /></Card>
            <History entries={entries} onMore={() => void more()} onRetry={reload} />
          </>
        )}
      </div>
    </main>
  )
}

function Card({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section aria-label={label} className="flex flex-col gap-4 md:rounded-xl md:border md:border-border md:bg-surface-sunken md:p-5">
      {children}
    </section>
  )
}

function NoTreasury() {
  return (
    <section className="flex flex-col items-start gap-3 py-6">
      <p className="m-0 text-muted-foreground">No account is your Treasury yet: the one your invoices are paid into.</p>
      <Link to={routes.accounts} className="flex h-11 items-center rounded-lg bg-accent px-4 font-medium text-accent-foreground">
        Pick which account is your Treasury
      </Link>
    </section>
  )
}

const names: Record<SegmentKey, string> = {
  available: 'Available', vat: 'VAT reserve', irpf: 'IRPF reserve', kept: 'You kept', autonomo: 'Autónomo', paid: 'Paid', reserve: 'In reserve',
}

/** One legend row: swatch · label · amount · %, and whatever goes after (Adjust). */
function LegendRow({ segment, label = names[segment.key], action, critical = false }: { segment: Segment; label?: string; action?: ReactNode; critical?: boolean }) {
  return (
    <div className="flex min-h-10 items-center gap-2.5 text-sm">
      <Swatch segment={segment.key} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {action}
      <span className={cn('font-medium tabular-nums', critical && 'text-critical')}>{formatMoney(segment.amount)}</span>
      <span className="w-10 text-right text-[13px] text-muted-foreground tabular-nums">{percent(segment.share)}</span>
    </div>
  )
}

function Balance({ treasury, onAdjusted }: { treasury: Treasury; onAdjusted: () => void }) {
  const [adjusting, setAdjusting] = useState<Tax | null>(null)
  const { segments, short } = balanceBar(treasury)
  const amounts = Object.fromEntries(segments.map((segment) => [segment.key, segment.amount]))
  const label = `Balance ${formatMoney(treasury.balance ?? 0)}: available ${formatMoney(amounts.available ?? 0)}, VAT ${formatMoney(amounts.vat ?? 0)}, IRPF ${formatMoney(amounts.irpf ?? 0)}`

  return (
    <Card label="Available">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-sm font-normal text-muted-foreground">Available</h2>
        <span className={cn('text-[44px] leading-[48px] font-semibold tracking-[-0.035em] md:text-[56px] md:leading-[60px]', short > 0 && 'text-critical')}>
          {formatMoney(treasury.available ?? 0)}
        </span>
        <span className="text-[13px] text-muted-foreground">{treasury.institution} · balance {formatMoney(treasury.balance ?? 0)}</span>
      </div>
      <StackedBar segments={segments} label={label} />
      {short > 0 && <p className="m-0 -mt-2 text-sm text-critical">The reserves are short by {formatMoney(short)}.</p>}
      <div className="flex flex-col">
        {segments.map((segment) => {
          const tax = segment.key === 'vat' || segment.key === 'irpf' ? segment.key : null
          return (
            <div key={segment.key}>
              <LegendRow
                segment={segment}
                critical={segment.key === 'available' && short > 0}
                action={tax && (
                  <button
                    type="button"
                    aria-expanded={adjusting === tax}
                    aria-label={`Adjust the ${taxLabels[tax]} reserve`}
                    onClick={() => setAdjusting(adjusting === tax ? null : tax)}
                    className="h-8 rounded-[6px] px-2 text-[13px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Adjust
                  </button>
                )}
              />
              {tax && adjusting === tax && <AdjustForm tax={tax} onDone={() => { setAdjusting(null); onAdjusted() }} onCancel={() => setAdjusting(null)} />}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

const fieldClass = 'h-10 min-w-0 rounded-[8px] border border-border-input bg-background px-2.5 text-base outline-none focus:border-foreground'

/** "−120" or "+80" on one reserve, with an optional note. Answers the treasury as it is after. */
function AdjustForm({ tax, onDone, onCancel }: { tax: Tax; onDone: () => void; onCancel: () => void }) {
  const setTreasury = useTreasuryStore((state) => state.setTreasury)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const value = parseMoney(amount)
    if (!Number.isFinite(value) || value === 0) return setError('Enter how much to add or take away, like −120 or 80.')
    setPending(true)
    setError(null)
    try {
      setTreasury(await adjustReserve(tax, round2(value), note.trim() || null))
      onDone()
    } catch (failure) {
      console.error(failure)
      setError(errorMessage(failure))
      setPending(false)
    }
  }

  return (
    <form onSubmit={save} aria-label={`Adjust the ${taxLabels[tax]} reserve`} className="flex flex-col gap-2 pb-3 pl-5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          aria-label="Amount"
          placeholder="−120 or +80"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className={cn(fieldClass, 'w-28 text-right')}
        />
        <input aria-label="Note (optional)" placeholder="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} className={cn(fieldClass, 'flex-[1_1_120px]')} />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-9 rounded-[8px] border border-border-control px-3 text-sm font-medium">Cancel</button>
        <button type="submit" disabled={pending} className="h-9 rounded-[8px] bg-accent px-3 text-sm font-medium text-accent-foreground disabled:opacity-40">Save</button>
      </div>
      {error && <p role="alert" className="m-0 text-sm text-critical">{error}</p>}
    </form>
  )
}

function ThisYear({ treasury }: { treasury: Treasury }) {
  const { year } = treasury
  const earned = earnedBar(year)
  const vat = vatBar(treasury)
  // In this card the IRPF is the year's, not the reserve.
  const nameOf = (key: SegmentKey) => (key === 'irpf' ? 'IRPF' : names[key])
  const words = (segments: Segment[]) => segments.map((segment) => `${nameOf(segment.key)} ${formatMoney(segment.amount)}`).join(', ')

  return (
    <Card label="This year">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-sm font-normal text-muted-foreground">Earned this year</h2>
        <span className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] md:text-[32px] md:leading-[38px]">{formatMoney(year.earned)}</span>
      </div>
      <StackedBar segments={earned} label={`Earned ${formatMoney(year.earned)}: ${words(earned)}`} />
      <div className="flex flex-col">
        {earned.map((segment) => <LegendRow key={segment.key} segment={segment} label={nameOf(segment.key)} />)}
      </div>
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <StackedBar segments={vat} label={`VAT collected ${formatMoney(year.vatCollected)}: ${words(vat)}`} className="h-2 opacity-80" />
        <p className="m-0 text-[13px] text-muted-foreground">
          VAT isn’t yours: collected {formatMoney(year.vatCollected)} · paid {formatMoney(year.vatPaid)}
        </p>
      </div>
    </Card>
  )
}

type HistoryProps = {
  entries: ReturnType<typeof useEntries>['entries']
  onMore: () => void
  onRetry: () => void
}

function History({ entries, onMore, onRetry }: HistoryProps) {
  return (
    <section aria-labelledby="history" className="flex flex-col">
      <h2 id="history" className="m-0 mb-2 text-[15px] leading-5 font-semibold">History</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {entries.items.map((entry) => (
          <li key={entry.id} className="flex min-h-11 items-center gap-3 border-t border-border text-sm">
            <span className="w-12 flex-none text-[13px] text-muted-foreground tabular-nums">{formatDay(entry.date)}</span>
            <span className="flex min-w-0 flex-1 flex-col py-1 md:flex-row md:gap-1.5 md:py-0">
              <span className="truncate">{entry.label}</span>
              <span className="truncate text-[13px] text-muted-foreground md:text-sm"><span className="hidden md:inline">· </span>{entryTypeLabels[entry.type]}</span>
            </span>
            <span className={cn('flex-none tabular-nums', entry.amount > 0 && 'text-positive')}>{formatMoney(entry.amount, { signed: true })}</span>
          </li>
        ))}
      </ul>
      {entries.loading && <Skeleton className="mt-2 h-11 w-full" />}
      {entries.error && <LoadError message="Couldn’t load the history." onRetry={onRetry} />}
      {!entries.loading && entries.items.length === 0 && !entries.error && <p className="m-0 text-sm text-muted-foreground">Nothing yet.</p>}
      {entries.hasMore && !entries.loading && (
        <button type="button" onClick={onMore} className="mt-3 h-11 self-start rounded-lg border border-border-control px-4 font-medium">Show more</button>
      )}
    </section>
  )
}
