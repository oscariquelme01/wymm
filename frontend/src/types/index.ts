export interface TransactionCategorization {
  id: string
  category: Category
}

export type GroupSource = 'user' | 'transfer'

/** A group as embedded in a transaction listing. */
export interface TransactionGroupRef {
  id: string
  name: string | null
  categoryId: string | null
  anchorTransactionId: string | null
  source: GroupSource
}

export interface Transaction {
  id: string
  /** Signed: money in positive, money out negative. */
  amount: number
  currency: string
  /** When it happened */
  date: string
  description: string
  /** Bank id; null while the bank hasn't settled the transaction yet */
  entryReference: string | null
  bankStatus: string | null
  /** YYYY-MM-DD */
  valueDate: string | null
  /** YYYY-MM-DD */
  bookingDate: string | null
  transactionDate: string | null
  creditorName?: string
  debtorName?: string
  account: Account
  transactionCategorization: TransactionCategorization | null
  groupId: string | null
  group: TransactionGroupRef | null
}

export type AccountTypes = 'wants' | 'needs' | 'investments'

export interface Account {
  id: string
  name: string
  currency: string
  type: AccountTypes
  institution: string
  balance: number
  externalId: string
  iban: string
}

export interface AccountUpdate {
  name?: string
  type?: AccountTypes
  institution?: string
}

/** Only these can change; amount, dates and account come from the bank. */
export interface TransactionUpdate {
  description?: string
  /** null makes the transaction uncategorized again */
  categoryId?: string | null
}

export type TransactionDirection = 'in' | 'out'

export interface TransactionGroup {
  id: string
  name: string | null
  categoryId: string | null
  anchorTransactionId: string | null
  anchorIsExplicit: boolean
  source: GroupSource
  transactionIds: string[]
  total: number
}

export interface GroupCreate {
  transactionIds: string[]
  name?: string | null
  categoryId?: string | null
  anchorTransactionId?: string | null
}

export interface BankData {
  name: string
  country: string
  accountTypes: string[]
  maximumConsentValidity: number
}

export interface Totals {
  income: number
  spending: number
}

export interface CategoryTotals {
  categoryId: string
  /** Counted directly in this category */
  own: Totals
  /** Including subcategories */
  total: Totals
}

export interface AnalyticsSummary {
  income: number
  spending: number
  net: number
  excluded: { count: number; total: number }
  /** Uncategorized or non-EUR: not counted as income or spending */
  unreviewed: { count: number; total: number }
  byCategory: CategoryTotals[]
}

export interface TimeseriesPoint {
  /** Bucket start, YYYY-MM-DD */
  date: string
  income: number
  spending: number
  net: number
  unreviewedCount: number
}

export type AnalyticsQueryType = 'summary' | 'timeseries'

export type TimeseriesInterval = 'day' | 'week' | 'month'

export interface AnalyticsFilters {
  queryType: AnalyticsQueryType
  startDate: string
  endDate: string
  interval?: TimeseriesInterval
  categoryId?: string
}

export type AnalyticsResult =
  | { kind: 'summary'; summary: AnalyticsSummary }
  | { kind: 'timeseries'; data: TimeseriesPoint[]; interval: TimeseriesInterval }

export type CategoryKind = 'expense' | 'income' | 'excluded'

export interface Category {
  id: string
  name: string
  parentId: string | null
  /** Inherited from the root */
  kind: CategoryKind | null
  /** Static root: can't be renamed, moved or deleted */
  isSystem: boolean
  systemKey: string | null
}

export interface CategoryCreate {
  name: string
  /** Required: new categories go under an existing one */
  parentId: string
}

export interface CategoryUpdate {
  name?: string
  parentId?: string
}
