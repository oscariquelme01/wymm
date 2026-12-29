const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

function parse(date: string): Date | null {
  const [year, month, day] = date.split('-').map(Number)
  return year && month && day ? new Date(year, month - 1, day) : null
}

/** `15 Nov` for a `YYYY-MM-DD` date; `15 Nov 2025` outside this year. */
export function formatDay(date: string, today = new Date()): string {
  const parsed = parse(date)
  if (!parsed) return date
  const text = dayMonth.format(parsed)
  return parsed.getFullYear() === today.getFullYear() ? text : `${text} ${parsed.getFullYear()}`
}

/** `15 Nov 2026`, always with the year. */
export function formatFullDate(date: string): string {
  const parsed = parse(date)
  return parsed ? `${dayMonth.format(parsed)} ${parsed.getFullYear()}` : date
}
