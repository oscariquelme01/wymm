// Activity's filters: what they are, their defaults, how they read in the URL and on the chips,
// and the API query they make. Pure (today is a parameter), so they're tested without rendering.

import { formatDay } from '@shared/lib/format-date'
import { formatMoneyWhole } from '@shared/lib/format-money'

export type TypeFilter = 'all' | 'in' | 'out'

export type ActivityFilters = {
  /** Inclusive `YYYY-MM-DD`. */
  from: string
  to: string
  /** Money in or out, by sign (a group: its net). */
  type: TypeFilter
  /** On the absolute amount, in euros. */
  min: number | null
  max: number | null
  /** Client-side search over the answer. */
  q: string
  unreviewed: boolean
}

export type Preset = 'this-month' | 'last-month' | 'this-year'

const pad = (value: number) => String(value).padStart(2, '0')
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const parseDate = (text: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return iso(date) === text ? date : null
}

const monthRange = (year: number, month: number) => ({ from: iso(new Date(year, month, 1)), to: iso(new Date(year, month + 1, 0)) })

export function presetRange(preset: Preset, today = new Date()): { from: string; to: string } {
  switch (preset) {
    case 'this-month': return monthRange(today.getFullYear(), today.getMonth())
    case 'last-month': return monthRange(today.getFullYear(), today.getMonth() - 1)
    case 'this-year': return { from: `${today.getFullYear()}-01-01`, to: `${today.getFullYear()}-12-31` }
  }
}

export const presets: readonly { value: Preset; label: string }[] = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-year', label: 'This year' },
]

export function matchingPreset({ from, to }: { from: string; to: string }, today = new Date()): Preset | null {
  return presets.find(({ value }) => {
    const range = presetRange(value, today)
    return range.from === from && range.to === to
  })?.value ?? null
}

const monthNames = new Intl.DateTimeFormat('en-US', { month: 'long' })

/** `December` (`December 2025` outside this year), `2026` for a whole year, else `3 Dec – 18 Dec`. */
export function rangeLabel({ from, to }: { from: string; to: string }, today = new Date()): string {
  const start = parseDate(from)
  const end = parseDate(to)
  if (!start || !end) return `${from} – ${to}`
  const wholeMonth = start.getDate() === 1 && end.getFullYear() === start.getFullYear() && end.getMonth() === start.getMonth()
    && iso(end) === monthRange(start.getFullYear(), start.getMonth()).to
  if (wholeMonth) {
    const name = monthNames.format(start)
    return start.getFullYear() === today.getFullYear() ? name : `${name} ${start.getFullYear()}`
  }
  if (from === `${start.getFullYear()}-01-01` && to === `${start.getFullYear()}-12-31`) return String(start.getFullYear())
  return `${formatDay(from, today)} – ${formatDay(to, today)}`
}

/** "Search December" for a preset range, just "Search" otherwise. */
export const searchPlaceholder = (filters: ActivityFilters, today = new Date()) =>
  matchingPreset(filters, today) ? `Search ${rangeLabel(filters, today)}` : 'Search'

export function defaultFilters(today = new Date()): ActivityFilters {
  return { ...presetRange('this-month', today), type: 'all', min: null, max: null, q: '', unreviewed: false }
}

export function isDefault(filters: ActivityFilters, today = new Date()): boolean {
  const defaults = defaultFilters(today)
  return (Object.keys(defaults) as (keyof ActivityFilters)[]).every((key) => filters[key] === defaults[key])
}

/** A typed amount: empty is no limit; comma decimals are fine; `NaN` when it isn't a number ≥ 0. */
export function parseAmount(text: string): number | null {
  const value = text.trim().replace(/€/g, '').replace(/\s/g, '')
  if (!value) return null
  const normalised = value.includes(',') && !value.includes('.') ? value.replace(',', '.') : value.replace(/,/g, '')
  return /^\d+(\.\d+)?$|^\.\d+$/.test(normalised) ? Number(normalised) : Number.NaN
}

/** `€20–€100`, `≥ €20`, `≤ €100`; `null` without limits. */
export function amountLabel(min: number | null, max: number | null): string | null {
  const money = (value: number) => (Number.isInteger(value) ? formatMoneyWhole(value) : `€${value.toFixed(2)}`)
  if (min !== null && max !== null) return `${money(min)}–${money(max)}`
  if (min !== null) return `≥ ${money(min)}`
  if (max !== null) return `≤ ${money(max)}`
  return null
}

const amountParam = (text: string | null) => {
  const value = text === null ? null : parseAmount(text)
  return value === null || Number.isNaN(value) ? null : value
}

/** The filters a URL asks for; anything missing or unreadable is the default. */
export function filtersFromSearch(params: URLSearchParams, today = new Date()): ActivityFilters {
  const defaults = defaultFilters(today)
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const rangeOk = parseDate(from) && parseDate(to) && from <= to
  const type = params.get('type')
  let min = amountParam(params.get('min'))
  let max = amountParam(params.get('max'))
  if (min !== null && max !== null && min > max) [min, max] = [null, null]
  return {
    from: rangeOk ? from : defaults.from,
    to: rangeOk ? to : defaults.to,
    type: type === 'in' || type === 'out' ? type : 'all',
    min,
    max,
    q: params.get('q') ?? '',
    unreviewed: params.get('unreviewed') === '1',
  }
}

/** The URL's query for the filters; defaults are left out. */
export function filtersToSearch(filters: ActivityFilters, today = new Date()): URLSearchParams {
  const defaults = defaultFilters(today)
  const params = new URLSearchParams()
  if (filters.from !== defaults.from || filters.to !== defaults.to) {
    params.set('from', filters.from)
    params.set('to', filters.to)
  }
  if (filters.type !== 'all') params.set('type', filters.type)
  if (filters.min !== null) params.set('min', String(filters.min))
  if (filters.max !== null) params.set('max', String(filters.max))
  if (filters.q) params.set('q', filters.q)
  if (filters.unreviewed) params.set('unreviewed', '1')
  return params
}

/** `GET /activity`'s query: everything but the search. */
export type ActivityQuery = {
  from: string
  to: string
  type?: 'in' | 'out'
  minAmount?: number
  maxAmount?: number
  unreviewed?: true
}

export function activityQuery(filters: ActivityFilters): ActivityQuery {
  return {
    from: filters.from,
    to: filters.to,
    ...(filters.type !== 'all' ? { type: filters.type } : {}),
    ...(filters.min !== null ? { minAmount: filters.min } : {}),
    ...(filters.max !== null ? { maxAmount: filters.max } : {}),
    ...(filters.unreviewed ? { unreviewed: true as const } : {}),
  }
}
