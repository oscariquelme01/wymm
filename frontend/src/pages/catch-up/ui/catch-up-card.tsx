import { useId } from 'react'
import type { Category } from '@entities/category'
import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { TitleField } from '@shared/ui'
import { accountLabel } from '@entities/account'
import { formatDay } from '@shared/lib/format-date'
import { BusinessExpenseToggle, useTreasuryStore } from '@entities/treasury'
import { backToFront, cardKind, isInflow, isSure, titleOf, type Draft } from '../model/card'
import type { CatchUpItem } from '../model/catch-up.schema'
import { FrontFace } from './front-face'
import { PaybackPicker } from './payback-picker'
import { InvoiceFace, PaymentFace } from './tax-faces'

type CatchUpCardProps = {
  item: CatchUpItem
  draft: Draft
  categories: readonly Category[]
  onChange: (patch: Partial<Draft>) => void
  /** Enter in the title: confirm the card. `false` when it isn't ready. */
  onConfirm: () => boolean
}

const linkClass = 'flex h-11 items-center text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'

/** One item: its name (editable) and amount, account and date, the bank's text, then the proposal. */
export function CatchUpCard({ item, draft, categories, onChange, onConfirm }: CatchUpCardProps) {
  const amountId = useId()
  const paying = draft.choice?.kind === 'payback'
  const kind = cardKind(item)
  const treasury = useTreasuryStore((state) => state.treasury.data)

  return (
    <article aria-labelledby={amountId} className="flex flex-col gap-5 rounded-2xl border border-border-control bg-surface p-5 text-[15px] leading-5 md:p-7">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-start gap-3">
          <TitleField value={titleOf(item, draft)} onChange={(name) => onChange({ name })} onEnter={onConfirm} />
          <h2
            id={amountId}
            className={cn('m-0 flex-none text-[22px] leading-8 font-semibold tracking-[-0.02em] md:text-[28px] md:leading-10', isInflow(item) && 'text-positive')}
          >
            {formatMoney(item.amount, { signed: true })}
          </h2>
        </div>
        <span className="text-sm text-muted-foreground">{accountLabel(item.account)} · {formatDay(item.date)}</span>
        <p className="m-0 font-mono text-[13px] leading-5 text-muted-foreground [overflow-wrap:anywhere]">{item.description}</p>
        {item.kind === 'group' && <GroupMembers item={item} />}
      </header>

      {kind === 'invoice' && <InvoiceFace item={item} draft={draft} onChange={onChange} rates={treasury?.rates} />}
      {kind === 'payment' && <PaymentFace item={item} draft={draft} onChange={onChange} treasury={treasury} />}
      {kind === 'standard' && (paying
        ? <PaybackPicker item={item} draft={draft} onChange={onChange} onBack={() => onChange(backToFront(draft))} />
        : <FrontFace item={item} draft={draft} categories={categories} onChange={onChange} />)}

      {kind === 'standard' && !isInflow(item) && (
        <div className="-my-2 border-t border-border-control pt-2">
          <BusinessExpenseToggle
            amount={item.amount}
            open={!!draft.business?.open}
            includesVat={!!draft.business?.includesVat}
            deductible={!!draft.business?.deductible}
            onChange={(patch) => onChange({ business: { ...draft.business, ...patch } })}
            rates={treasury?.rates}
          />
        </div>
      )}

      {kind === 'standard' && !paying && isSure(item, categories) && (
        <div className="-my-2 flex">
          <button
            type="button"
            aria-expanded={!!draft.changing}
            onClick={() => onChange(draft.changing ? { changing: false, choice: undefined } : { changing: true })}
            className={linkClass}
          >
            {draft.changing ? 'Keep the proposal' : 'Change'}
          </button>
        </div>
      )}
    </article>
  )
}

/** A group's transactions, compact. */
function GroupMembers({ item }: { item: CatchUpItem }) {
  return (
    <div className="mt-1 flex flex-col gap-1">
      <span className="text-[13px] leading-[18px] text-muted-foreground">{item.members.length} grouped</span>
      <ul className="m-0 flex list-none flex-col p-0">
        {item.members.map((member) => (
          <li key={member.id} className="flex min-h-8 items-center justify-between gap-3 border-t border-border-control text-sm first:border-t-0">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="flex-none text-muted-foreground">{formatDay(member.date)}</span>
              <span className={cn('truncate', !member.name && 'font-mono text-xs')}>{member.name ?? member.description}</span>
            </span>
            <span className={cn('flex-none', member.amount > 0 && 'text-positive')}>{formatMoney(member.amount, { signed: true })}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
