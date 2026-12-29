export { summarySchema, type Summary } from './model/summary.schema'
export type { AnalyticsQuery } from './api/analytics-query'
export { getSummary } from './api/get-summary'
// Mock data for other slices' mocks (`npm run dev:mock` only; production never reaches it).
export { ledgerMock, ledgerMonthsBetween } from './api/analytics-ledger.mock'
