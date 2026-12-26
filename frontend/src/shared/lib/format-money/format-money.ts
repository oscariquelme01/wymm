// Money as the design shows it: `€17,289.60`, `−€42.10` (a real minus sign), `€25k` on chart axes.
// Amounts are euros as numbers, signed: money in is positive.

const MINUS = '−'

const cents = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

function sign(amount: number, signed: boolean) {
  if (amount < 0) return MINUS
  return signed && amount > 0 ? '+' : ''
}

/** `€1,234.50`; `−€1,234.50` when negative; `+€1,234.50` too with `signed`. */
export function formatMoney(amount: number, { signed = false } = {}): string {
  return `${sign(amount, signed)}€${cents.format(Math.abs(amount))}`
}

/** Rounded to the euro: `€1,235`. */
export function formatMoneyWhole(amount: number): string {
  return `${sign(Math.round(amount), false)}€${whole.format(Math.abs(Math.round(amount)))}`
}

/** For chart axes: `€0`, `€500`, `€5k`, `€1.5k`, `€75k`. */
export function formatMoneyCompact(amount: number): string {
  const abs = Math.abs(amount)
  const text = abs >= 1000 ? `${Number((abs / 1000).toFixed(1))}k` : whole.format(abs)
  return `${amount < 0 ? MINUS : ''}€${text}`
}
