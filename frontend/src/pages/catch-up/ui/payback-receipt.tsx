import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { formatDay } from '@shared/lib/format-date'
import type { PaybackCandidate } from '../model/catch-up.schema'

type PaybackReceiptProps = {
  expense: PaybackCandidate
  /** The money coming back (positive). */
  inflow: number
  /** When the money came back. */
  date: string
  className?: string
}

/**
 * An expense and the money that pays it back, added up like a receipt: what it cost, what came
 * back, and what it costs now. Fully paid back shows a check.
 */
export function PaybackReceipt({ expense, inflow, date, className }: PaybackReceiptProps) {
  const net = Math.round((expense.amount + inflow) * 100) / 100
  const settled = Math.abs(net) < 0.005
  const earlier = expense.paybacks > 0 ? ` · ${expense.paybacks} payback${expense.paybacks === 1 ? '' : 's'} so far` : ''

  return (
    <div className={cn('flex flex-col rounded-xl border border-border-control bg-background px-4 py-1', className)}>
      <Line label={expense.name} detail={`${formatDay(expense.date)}${earlier}`} amount={formatMoney(expense.amount, { signed: true })} />
      <Line label="Paid back" detail={formatDay(date)} amount={formatMoney(inflow, { signed: true })} positive />
      <div className="flex min-h-12 items-center justify-between gap-3 border-t border-dashed border-border-input">
        <span className="flex items-center gap-2 font-semibold">
          {settled && <CheckBadge />}
          {settled ? 'Fully paid back' : net > 0 ? 'In your favor' : 'Now costs you'}
        </span>
        <span className={cn('text-[17px] font-semibold', settled || net > 0 ? 'text-positive' : 'text-foreground')}>
          {formatMoney(Math.abs(net))}
        </span>
      </div>
    </div>
  )
}

function Line({ label, detail, amount, positive = false }: { label: string; detail: string; amount: string; positive?: boolean }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-3">
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{label}</span>
        <span className="text-[13px] leading-[18px] text-muted-foreground">{detail}</span>
      </span>
      <span className={cn('flex-none font-medium', positive && 'text-positive')}>{amount}</span>
    </div>
  )
}

function CheckBadge() {
  return (
    <span aria-hidden="true" className="flex size-5 items-center justify-center rounded-full bg-positive text-background">
      <svg width={12} height={12} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M4 10.5l4 4 8-9" /></svg>
    </span>
  )
}
