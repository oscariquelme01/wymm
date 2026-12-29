import type { CatchUpItem } from '../model/catch-up.schema'

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** `15 Nov` for a `YYYY-MM-DD` date; `15 Nov 2025` outside this year. */
export function formatDay(date: string, today = new Date()): string {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  const text = dayMonth.format(new Date(year, month - 1, day))
  return year === today.getFullYear() ? text : `${text} ${year}`
}

const roleLabels = { treasury: 'Treasury', needs: 'Needs', wants: 'Wants' } as const

/** `Needs · BBVA`; just the bank until the account has a role. */
export function accountLabel(account: CatchUpItem['account']): string {
  return account.role ? `${roleLabels[account.role]} · ${account.institution}` : account.institution
}
