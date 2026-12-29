import { InvoiceSummary, MoneyField, taxLabels, type Rates, type Treasury } from '@entities/treasury'
import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { parseMoney } from '@shared/lib/parse-money'
import { invoiceOf, type Draft, type Payment } from '../model/card'
import type { CatchUpItem } from '../model/catch-up.schema'

const linkClass = 'flex h-11 items-center self-start text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'

type FaceProps = { item: CatchUpItem; draft: Draft; onChange: (patch: Partial<Draft>) => void }

/** Money into Treasury: an invoice. What it earned, the VAT that isn't yours, the IRPF, what you keep. */
export function InvoiceFace({ item, draft, onChange, rates }: FaceProps & { rates?: Rates }) {
  const { breakdown, valid } = invoiceOf(item, draft, rates)
  const fields = draft.invoice ?? {}
  const shown = (typed: string | undefined, value: number) => typed ?? value.toFixed(2)
  const invalid = (typed: string | undefined) => !valid && typed !== undefined && !(parseMoney(typed) >= 0)

  return (
    <div className="flex flex-col gap-3">
      <InvoiceSummary breakdown={breakdown} />
      {fields.open && (
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label="VAT" value={shown(fields.vat, breakdown.vat)} onChange={(vat) => onChange({ invoice: { ...fields, vat } })} invalid={invalid(fields.vat)} />
          <MoneyField
            label="IRPF set aside"
            value={shown(fields.irpfSetAside, breakdown.irpfSetAside)}
            onChange={(irpfSetAside) => onChange({ invoice: { ...fields, irpfSetAside } })}
            invalid={invalid(fields.irpfSetAside)}
          />
        </div>
      )}
      <button type="button" aria-expanded={!!fields.open} onClick={() => onChange({ invoice: { ...fields, open: !fields.open } })} className={cn(linkClass, '-my-2')}>
        {fields.open ? 'Done' : 'Change'}
      </button>
    </div>
  )
}

const payments: { value: Payment; label: string; note?: string }[] = [
  { value: 'vat', label: 'VAT' },
  { value: 'irpf', label: 'IRPF' },
  { value: 'autonomo', label: 'Autónomo', note: 'Social security' },
  { value: 'transfer', label: 'Transfer', note: 'To Needs or Wants' },
]

/** Money out of Treasury: a tax (from its reserve), Autónomo, or a transfer. Tapping selects; Confirm files. */
export function PaymentFace({ item, draft, onChange, treasury }: FaceProps & { treasury: Treasury | null }) {
  const paid = Math.abs(item.amount)
  const selected = draft.payment
  const reserve = selected === 'vat' || selected === 'irpf' ? treasury?.reserves[selected] ?? null : null

  return (
    <div className="flex flex-col gap-3">
      <span className="font-medium">What did you pay?</span>
      <div role="group" aria-label="What did you pay?" className="grid grid-cols-2 gap-2">
        {payments.map(({ value, label, note }) => {
          const on = selected === value
          const pot = value === 'vat' || value === 'irpf' ? treasury?.reserves[value] : undefined
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ payment: value })}
              className={cn(
                'flex min-h-[72px] flex-col items-start justify-center gap-0.5 rounded-xl border bg-background px-3.5 py-2.5 text-left hover:border-foreground',
                on ? 'border-positive shadow-[inset_0_0_0_1px_var(--color-positive)]' : 'border-border-control',
              )}
            >
              <span className="text-[17px] leading-6 font-semibold">{label}</span>{' '}
              <span className="text-[13px] leading-[18px] text-muted-foreground">
                {pot !== undefined ? `Reserve ${formatMoney(pot)}` : note}
              </span>
            </button>
          )
        })}
      </div>
      {reserve !== null && reserve < paid && (
        <p className="m-0 text-sm text-muted-foreground">
          The {taxLabels[selected as 'vat' | 'irpf']} reserve is short by {formatMoney(paid - reserve)}.
        </p>
      )}
    </div>
  )
}
