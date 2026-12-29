import { useState } from 'react'
import { BusinessExpenseToggle, invoiceBreakdown, InvoiceSummary, MoneyField, taxLabels, useTreasuryStore } from '@entities/treasury'
import { parseMoney } from '@shared/lib/parse-money'
import type { ActivityItem } from '../model/activity.schema'
import { useActivityStore } from '../model/activity.store'

const linkClass = 'flex h-9 items-center self-start text-[13px] font-medium text-accent hover:underline'

/**
 * What a transaction means for the Treasury reserves: an invoice's breakdown (changeable), the
 * reserve a tax payment came from, or — other money out — whether it's a business expense.
 */
export function TaxSection({ item }: { item: ActivityItem }) {
  if (item.kind !== 'transaction') return null
  const treasury = item.account.role === 'treasury'
  if (treasury && item.amount > 0) return <InvoiceTax item={item} />
  if (item.tax?.taxPayment) return <p className="m-0 text-sm text-muted-foreground">Paid from the {taxLabels[item.tax.taxPayment]} reserve.</p>
  if (!treasury && item.amount < 0) return <BusinessTax item={item} />
  return null
}

function InvoiceTax({ item }: { item: ActivityItem }) {
  const edit = useActivityStore((state) => state.edit)
  const saving = useActivityStore((state) => state.saving)
  const rates = useTreasuryStore((state) => state.treasury.data?.rates)
  const saved = item.tax?.invoice
  const breakdown = invoiceBreakdown(item.amount, rates, saved ? { vat: saved.vat, irpfSetAside: saved.irpfSetAside } : {})
  const [open, setOpen] = useState(false)
  const [vat, setVat] = useState(breakdown.vat.toFixed(2))
  const [irpfSetAside, setIrpfSetAside] = useState(breakdown.irpfSetAside.toFixed(2))
  const typedVat = parseMoney(vat)
  const typedIrpf = parseMoney(irpfSetAside)
  const valid = typedVat >= 0 && typedIrpf >= 0

  const save = async () => {
    const next = invoiceBreakdown(item.amount, rates, { vat: typedVat, irpfSetAside: typedIrpf })
    if (await edit(item, { invoice: { vat: next.vat, irpfWithheld: next.irpfWithheld, irpfSetAside: next.irpfSetAside } })) setOpen(false)
  }

  return (
    <section aria-label="Taxes" className="flex flex-col gap-2">
      <InvoiceSummary breakdown={breakdown} />
      {!saved && <p className="m-0 text-[13px] text-muted-foreground">Not set aside yet.</p>}
      {open
        ? (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-3">
              <MoneyField label="VAT" value={vat} onChange={setVat} invalid={!(typedVat >= 0)} />
              <MoneyField label="IRPF set aside" value={irpfSetAside} onChange={setIrpfSetAside} invalid={!(typedIrpf >= 0)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="flex h-9 items-center rounded-[8px] border border-border-input px-3 text-[13px] font-medium">Cancel</button>
              <button
                type="button"
                disabled={!valid || saving !== null}
                onClick={() => void save()}
                className="flex h-9 items-center rounded-[8px] bg-accent px-4 text-[13px] font-medium text-accent-foreground disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </div>
        )
        : <button type="button" onClick={() => setOpen(true)} className={linkClass}>{saved ? 'Change' : 'Set aside'}</button>}
    </section>
  )
}

function BusinessTax({ item }: { item: ActivityItem }) {
  const edit = useActivityStore((state) => state.edit)
  const rates = useTreasuryStore((state) => state.treasury.data?.rates)
  const saved = item.tax?.business ?? null
  // Ticked open but no box yet: nothing to save until a box is.
  const [open, setOpen] = useState(!!saved)
  const flags = saved ?? { includesVat: false, deductible: false }

  return (
    <section aria-label="Taxes">
      <BusinessExpenseToggle
        amount={item.amount}
        open={open}
        includesVat={flags.includesVat}
        deductible={flags.deductible}
        rates={rates}
        onChange={(patch) => {
          if (patch.open !== undefined) {
            setOpen(patch.open)
            if (!patch.open && saved) void edit(item, { business: null })
            return
          }
          const next = { ...flags, ...patch }
          void edit(item, { business: next.includesVat || next.deductible ? next : null })
        }}
      />
    </section>
  )
}
