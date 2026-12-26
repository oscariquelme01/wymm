import { create } from 'zustand'
import { errorMessage, idleRequest, type RequestState } from '@shared/api'
import { getSummary } from '../api/get-summary'
import { getTimeseries } from '../api/get-timeseries'
import { listCategories } from '../api/list-categories'
import type { Summary, TimeseriesPoint } from './analytics.schema'
import type { Category } from './category.schema'
import { addMonths, currentPeriod, periodKey, periodRange, switchMode, type Period, type PeriodMode } from './period'

type HomeState = {
  period: Period
  /** Totals and spending by category for `period`. */
  summary: RequestState<Summary>
  /** Monthly mode: the 13 months ending at `period`. */
  monthly: RequestState<TimeseriesPoint[]>
  /** Yearly mode: every year up to this one. */
  yearly: RequestState<TimeseriesPoint[]>
  categories: RequestState<Category[]>
  setMode: (mode: PeriodMode) => void
  setPeriod: (period: Period) => void
  /** Loads what the current period needs; answers for a previous period are dropped. */
  load: () => Promise<void>
}

type RequestField = 'summary' | 'monthly' | 'yearly' | 'categories'

export const useHomeStore = create<HomeState>((set, get) => {
  // The request each field is waiting for, so a slow answer for a previous choice can't land.
  const latest: Partial<Record<RequestField, string>> = {}

  async function fetchInto<T>(field: RequestField, key: string, fetcher: () => Promise<T>) {
    const current = get()[field] as RequestState<T>
    if (latest[field] === key && (current.status === 'loading' || current.status === 'ready')) return

    latest[field] = key
    set({ [field]: { status: 'loading', data: current.data, error: null } })
    try {
      const data = await fetcher()
      if (latest[field] === key) set({ [field]: { status: 'ready', data, error: null } })
    } catch (error) {
      console.error(error)
      if (latest[field] === key) set({ [field]: { status: 'error', data: current.data, error: errorMessage(error) } })
    }
  }

  return {
    period: currentPeriod('month'),
    summary: idleRequest,
    monthly: idleRequest,
    yearly: idleRequest,
    categories: idleRequest,

    setMode: (mode) => set((state) => ({ period: switchMode(state.period, mode) })),
    setPeriod: (period) => set({ period }),

    load: async () => {
      const { period } = get()
      const requests = [
        fetchInto('categories', 'all', listCategories),
        fetchInto('summary', periodKey(period), () => getSummary(periodRange(period))),
      ]

      if (period.mode === 'month') {
        const startDate = periodRange(addMonths(period, -12)).startDate
        const { endDate } = periodRange(period)
        requests.push(fetchInto('monthly', periodKey(period), () => getTimeseries({ startDate, endDate, interval: 'month' })))
      } else {
        const { endDate } = periodRange(currentPeriod('year'))
        requests.push(fetchInto('yearly', 'all', () => getTimeseries({ endDate, interval: 'year' })))
      }

      await Promise.all(requests)
    },
  }
})
