import { round2, type Treasury, type TreasuryMonth } from '@entities/treasury'

export type SegmentKey = 'available' | 'vat' | 'irpf' | 'kept' | 'autonomo' | 'paid' | 'reserve'

export type Segment = {
  key: SegmentKey
  amount: number
  /** Its width in the bar: a fraction of the bar's total (0–1). */
  width: number
  /** For the legend: a fraction of what the bar stands for (the balance, what was earned…). */
  share: number
}

/** `parts` laid along a bar of `total`: negatives count as 0; widths never add up past 1. */
export function stack(total: number, parts: readonly { key: SegmentKey; amount: number }[]): Segment[] {
  const sizes = parts.map((part) => Math.max(0, part.amount))
  const filled = sizes.reduce((sum, size) => sum + size, 0)
  const scale = total > 0 ? Math.max(total, filled) : filled
  return parts.map((part, index) => ({
    key: part.key,
    amount: part.amount,
    width: scale > 0 ? sizes[index]! / scale : 0,
    share: total > 0 ? part.amount / total : 0,
  }))
}

/**
 * The Treasury balance as Available, VAT reserve, IRPF reserve. When the reserves are more than
 * the balance, the bar is all reserves and `short` says by how much.
 */
export function balanceBar(treasury: Treasury): { segments: Segment[]; short: number } {
  const balance = treasury.balance ?? 0
  const available = treasury.available ?? round2(balance - treasury.reserves.vat - treasury.reserves.irpf)
  return {
    segments: stack(balance, [
      { key: 'available', amount: available },
      { key: 'vat', amount: treasury.reserves.vat },
      { key: 'irpf', amount: treasury.reserves.irpf },
    ]),
    short: available < 0 ? round2(-available) : 0,
  }
}

/** This year's IRPF: withheld + set aside − deductions. */
export const yearIrpf = (year: Treasury['year']) => round2(year.irpfWithheld + year.irpfSetAside - year.irpfDeductions)

/** What was earned this year: what the user kept, the IRPF, Autónomo. */
export function earnedBar(year: Treasury['year']): Segment[] {
  const irpf = yearIrpf(year)
  return stack(year.earned, [
    { key: 'kept', amount: round2(year.earned - irpf - year.autonomo) },
    { key: 'irpf', amount: irpf },
    { key: 'autonomo', amount: year.autonomo },
  ])
}

/** The VAT collected this year: paid, and what of the rest is still in the reserve. */
export function vatBar(treasury: Treasury): Segment[] {
  const { vatCollected, vatPaid } = treasury.year
  const reserve = Math.min(treasury.reserves.vat, Math.max(0, round2(vatCollected - vatPaid)))
  return stack(vatCollected, [
    { key: 'paid', amount: vatPaid },
    { key: 'reserve', amount: reserve },
  ])
}

export type MonthColumn = {
  month: string
  /** `Jan`. */
  label: string
  /** `null` for months still to come. */
  data: { earned: number; kept: number; irpf: number; autonomo: number } | null
}

const shortMonth = (index: number) => new Date(2000, index, 1).toLocaleString('en-US', { month: 'short' })

/** January to December of `year`: the months the API gave, the rest empty. */
export function monthColumns(year: number, months: readonly TreasuryMonth[]): MonthColumn[] {
  const byMonth = new Map(months.map((entry) => [entry.month, entry]))
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    const entry = byMonth.get(month)
    return {
      month,
      label: shortMonth(index),
      data: entry ? { earned: entry.earned, kept: round2(entry.earned - entry.irpf - entry.autonomo), irpf: entry.irpf, autonomo: entry.autonomo } : null,
    }
  })
}

/** "40%"; under 1% (but not 0) as "<1%". */
export function percent(share: number): string {
  if (share > 0 && share < 0.01) return '<1%'
  return `${Math.round(share * 100)}%`
}
