import { useState } from 'react'
import { accountLabel } from '@entities/account'
import { CategoryTreePicker, findCategory, type Category } from '@entities/category'
import { cn } from '@shared/lib/cn'
import { formatFullDate, formatDay } from '@shared/lib/format-date'
import { formatMoney } from '@shared/lib/format-money'
import { TitleField } from '@shared/ui'
import { displayName } from '../model/activity'
import type { ActivityItem } from '../model/activity.schema'
import { useActivityStore } from '../model/activity.store'
import { TaxSection } from './tax-section'

type TransactionDetailsProps = {
  item: ActivityItem
  categories: readonly Category[]
  /** `page` on phone and tablet; `drawer` beside the desktop table (with Close). */
  variant: 'page' | 'drawer'
  onClose?: () => void
  /** After unlinking: what to show now (the group, or the transaction left when it dissolved). */
  onShow: (id: string) => void
}

const buttonClass = 'flex h-9 flex-none items-center rounded-[8px] border border-border-input px-3 text-[13px] font-medium disabled:opacity-40'

/** One item: its name (editable), amount and bank text; date, account and category (changeable); a group's transactions. */
export function TransactionDetails({ item, categories, variant, onClose, onShow }: TransactionDetailsProps) {
  const edit = useActivityStore((state) => state.edit)
  const unlink = useActivityStore((state) => state.unlink)
  const saving = useActivityStore((state) => state.saving)
  const editError = useActivityStore((state) => (state.editError?.id === item.id ? state.editError.message : null))

  const savedName = displayName(item)
  const [name, setName] = useState(savedName ?? '')
  const [changing, setChanging] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)

  const drawer = variant === 'drawer'
  const inflow = item.amount > 0
  const category = findCategory(categories, item.categoryId)

  const saveName = () => {
    const next = name.trim() || null
    if (next !== savedName) void edit(item, { name: next })
  }

  const confirmCategory = async () => {
    if (picked && (await edit(item, { categoryId: picked }))) {
      setChanging(false)
      setPicked(null)
    }
  }

  const row = cn('flex items-center justify-between gap-3', drawer ? 'min-h-9' : 'min-h-11')

  return (
    <div className={cn('flex flex-col', drawer ? 'gap-[18px]' : 'gap-6')}>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start gap-2">
          <TitleField
            value={name}
            onChange={setName}
            onBlur={saveName}
            placeholder="Name it"
            className={drawer ? 'text-[17px] leading-[22px] md:text-[17px] md:leading-[22px]' : 'md:text-[24px] md:leading-8'}
          />
          {onClose && (
            <button type="button" onClick={onClose} className="-mr-2.5 h-9 flex-none px-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
              Close
            </button>
          )}
        </div>
        {!drawer && <Amount amount={item.amount} drawer={drawer} />}
        <span className="font-mono text-xs leading-[18px] text-muted-foreground [overflow-wrap:anywhere]">{item.description}</span>
      </div>
      {drawer && <Amount amount={item.amount} drawer={drawer} />}

      <section
        aria-label="Details"
        className={cn('flex flex-col', !drawer && 'rounded-xl border border-border bg-surface-sunken px-4 py-1.5')}
      >
        <div className={row}>
          <span className="text-muted-foreground">Category</span>
          <span className="flex items-center gap-3 text-right">
            {category ? category.name : <span className="text-muted-foreground">Not reviewed</span>}
            {!changing && (
              <button type="button" onClick={() => setChanging(true)} className="h-9 text-[13px] font-medium text-accent hover:underline">
                Change
              </button>
            )}
          </span>
        </div>
        {changing && (
          <div className="flex flex-col gap-2 pb-3">
            <CategoryTreePicker
              categories={categories}
              selectable={(candidate) => inflow || candidate.kind !== 'income'}
              value={picked ?? item.categoryId}
              onChange={setPicked}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setChanging(false); setPicked(null) }} className={buttonClass}>Cancel</button>
              <button
                type="button"
                onClick={() => void confirmCategory()}
                disabled={!picked || picked === item.categoryId || saving !== null}
                className="flex h-9 items-center rounded-[8px] bg-accent px-4 text-[13px] font-medium text-accent-foreground disabled:opacity-40"
              >
                Confirm
              </button>
            </div>
          </div>
        )}
        <div className={row}>
          <span className="text-muted-foreground">Date</span>
          <span className="text-right">{formatFullDate(item.date)}</span>
        </div>
        <div className={row}>
          <span className="text-muted-foreground">Account</span>
          <span className="text-right">{accountLabel(item.account)}</span>
        </div>
      </section>

      <TaxSection item={item} />

      {item.kind === 'group' && (
        <section aria-labelledby={`${item.id}-linked`} className="flex flex-col">
          <h3 id={`${item.id}-linked`} className="m-0 mb-1.5 text-sm leading-5 font-semibold">{item.members.length} grouped</h3>
          {item.members.map((member) => (
            <div key={member.id} className="flex min-h-12 items-center gap-3 border-t border-border-control py-1.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn('truncate', !member.name && 'font-mono text-xs')}>{member.name ?? member.description}</span>
                <span className="text-[13px] leading-[18px] text-muted-foreground">{formatDay(member.date)} · {accountLabel(member.account)}</span>
              </span>
              <span className={cn('flex-none', member.amount > 0 && 'text-positive')}>{formatMoney(member.amount, { signed: true })}</span>
              <button
                type="button"
                aria-label={`Unlink ${member.name ?? member.description}`}
                disabled={saving !== null}
                onClick={async () => {
                  const next = await unlink(item, member.id)
                  if (next) onShow(next)
                }}
                className={buttonClass}
              >
                Unlink
              </button>
            </div>
          ))}
        </section>
      )}

      {editError && <p role="alert" className="m-0 text-sm text-critical">{editError}</p>}
    </div>
  )
}

function Amount({ amount, drawer }: { amount: number; drawer: boolean }) {
  return (
    <div
      className={cn(
        'font-semibold',
        drawer ? 'text-[32px] leading-[38px] tracking-[-0.03em]' : 'text-[40px] leading-[44px] tracking-[-0.035em]',
        amount > 0 && 'text-positive',
      )}
    >
      {formatMoney(amount, { signed: true })}
    </div>
  )
}
