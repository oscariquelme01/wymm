import { useId } from 'react'
import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { businessRelief, DEFAULT_RATES, type InvoiceBreakdown } from '../lib/tax'
import type { Rates } from '../model/treasury.schema'

/** "Earned · VAT (not yours) · IRPF (withheld + set aside)", and what the user keeps, big. */
export function InvoiceSummary({ breakdown, className }: { breakdown: InvoiceBreakdown; className?: string }) {
  const { earned, vat, irpf, irpfWithheld, irpfSetAside, keep } = breakdown
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <p className="m-0 text-sm text-muted-foreground">
        Earned {formatMoney(earned)} · VAT {formatMoney(vat)} (not yours) · IRPF {formatMoney(irpf)} ({formatMoney(irpfWithheld)} withheld + {formatMoney(irpfSetAside)} set aside)
      </p>
      <p className="m-0 text-[22px] leading-7 font-semibold tracking-[-0.01em] md:text-[26px] md:leading-8">
        You keep <span className="text-positive">{formatMoney(keep)}</span>
      </p>
    </div>
  )
}

type MoneyFieldProps = { label: string; value: string; onChange: (value: string) => void; invalid?: boolean }

/** A euro amount, comma decimals accepted. */
export function MoneyField({ label, value, onChange, invalid = false }: MoneyFieldProps) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] leading-[18px] text-muted-foreground">{label}</label>
      <span className={cn('flex h-11 items-center gap-1 rounded-md border bg-background px-3 focus-within:border-foreground', invalid ? 'border-critical' : 'border-border-input')}>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
          className="w-full min-w-0 flex-1 border-0 bg-transparent text-base font-medium outline-none"
        />
        <span aria-hidden="true" className="text-muted-foreground">€</span>
      </span>
    </div>
  )
}

type BusinessExpenseToggleProps = {
  amount: number
  open: boolean
  includesVat: boolean
  deductible: boolean
  onChange: (patch: { open?: boolean; includesVat?: boolean; deductible?: boolean }) => void
  rates?: Rates
}

/**
 * "Business expense": two independent boxes (foreign suppliers often charge no Spanish VAT), and
 * what they take off the reserves.
 */
export function BusinessExpenseToggle({ amount, open, includesVat, deductible, onChange, rates = DEFAULT_RATES }: BusinessExpenseToggleProps) {
  const relief = businessRelief(amount, { includesVat, deductible }, rates)
  const effect = [includesVat && `VAT reserve ${formatMoney(-relief.vat)}`, deductible && `IRPF reserve ${formatMoney(-relief.irpf)}`].filter(Boolean).join(' · ')
  return (
    <div className="flex flex-col">
      <label className="flex min-h-11 items-center gap-2.5">
        <input type="checkbox" checked={open} onChange={(event) => onChange({ open: event.target.checked })} className="m-0 size-5 flex-none accent-positive" />
        <span className="font-medium">Business expense</span>
      </label>
      {open && (
        <div className="flex flex-col pl-[30px]">
          <div className="flex flex-wrap gap-x-7">
            <label className="flex min-h-11 items-center gap-2.5">
              <input type="checkbox" checked={includesVat} onChange={(event) => onChange({ includesVat: event.target.checked })} className="m-0 size-5 flex-none accent-positive" />
              <span>Includes VAT</span>
            </label>
            <label className="flex min-h-11 items-center gap-2.5">
              <input type="checkbox" checked={deductible} onChange={(event) => onChange({ deductible: event.target.checked })} className="m-0 size-5 flex-none accent-positive" />
              <span>Deductible</span>
            </label>
          </div>
          {effect && <p className="m-0 text-sm text-muted-foreground">{effect}</p>}
        </div>
      )}
    </div>
  )
}
