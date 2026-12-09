const DAY_MS = 24 * 60 * 60 * 1000

const parse = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`)

/** YYYY-MM-DD of a Date, in UTC. */
export const toIsoDate = (date: Date) => date.toISOString().slice(0, 10)

/** Whole days from `a` to `b` (both YYYY-MM-DD). Negative when `b` is earlier. */
export const daysBetween = (a: string, b: string) =>
  Math.round((parse(b) - parse(a)) / DAY_MS)

export const addDays = (isoDate: string, days: number) =>
  toIsoDate(new Date(parse(isoDate) + days * DAY_MS))

export const elapsedDays = (from: Date, to: Date) =>
  (to.getTime() - from.getTime()) / DAY_MS
