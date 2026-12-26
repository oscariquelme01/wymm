import axios from 'axios'
import type {
  BankData,
  TimeseriesPoint,
  Transaction,
  Account,
  AccountUpdate,
  TransactionDirection,
  TransactionUpdate,
  Category,
  CategoryCreate,
  CategoryUpdate,
  AnalyticsSummary,
  TimeseriesInterval,
  TransactionGroup,
  GroupCreate,
} from '@/types'

const api = axios.create({
  baseURL: import.meta.env.PROD ? '/api' : 'http://localhost:3000',
})

export const fetchBanks = async (): Promise<BankData[]> => {
  const response = await api.get('/banking/list-banks')
  return response.data
}

export const connectBank = async (institutionId: string, country: string): Promise<string> => {
  const response = await api.post('/auth/connect-account', {
    institutionId,
    country,
  })
  return response.data
}

export const fetchSummary = async (
  startDate: string,
  endDate: string,
  categoryId?: string
): Promise<AnalyticsSummary> => {
  const response = await api.get('/analytics/summary', {
    params: { startDate, endDate, categoryId },
  })
  return response.data
}

export const fetchTimeseries = async (
  startDate: string,
  endDate: string,
  interval: TimeseriesInterval,
  categoryId?: string
): Promise<TimeseriesPoint[]> => {
  const response = await api.get('/analytics/timeseries', {
    params: { startDate, endDate, interval, categoryId },
  })
  return response.data
}

export const fetchTransactions = async (
  startDate?: string,
  endDate?: string,
  direction?: TransactionDirection,
  accountId?: string,
  minAmount?: number,
  maxAmount?: number,
  categoryId?: string
): Promise<Transaction[]> => {
  const response = await api.get('/transactions', {
    params: { startDate, endDate, direction, accountId, minAmount, maxAmount, categoryId },
  })
  return response.data
}

export const fetchAccounts = async (): Promise<Account[]> => {
  const response = await api.get('/accounts')
  return response.data
}

export const updateAccount = async (id: string, data: AccountUpdate): Promise<Account> => {
  const response = await api.patch(`/accounts/${id}`, data)
  return response.data
}

export const deleteAccount = async (id: string): Promise<void> => {
  await api.delete(`/accounts/${id}`)
}

export const syncAccount = async (id: string): Promise<void> => {
  await api.post(`/accounts/${id}/sync`)
}

export const syncAllAccounts = async (): Promise<{ accountsSynced: number; newTransactions: number; errors: string[] }> => {
  const response = await api.post('/accounts/sync-accounts')
  return response.data
}

export const updateTransaction = async (
  id: string,
  data: TransactionUpdate
): Promise<Transaction> => {
  const response = await api.patch(`/transactions/${id}`, data)
  return response.data
}

// Groups

export const createGroup = async (data: GroupCreate): Promise<TransactionGroup> => {
  const response = await api.post('/groups', data)
  return response.data
}

export const updateGroup = async (
  id: string,
  data: { name?: string | null; categoryId?: string | null; anchorTransactionId?: string | null }
): Promise<TransactionGroup> => {
  const response = await api.patch(`/groups/${id}`, data)
  return response.data
}

export const deleteGroup = async (id: string): Promise<void> => {
  await api.delete(`/groups/${id}`)
}

// Categories

export const fetchCategories = async (): Promise<Category[]> => {
  const response = await api.get('/categories')
  return response.data
}

export const fetchCategory = async (id: string): Promise<Category> => {
  const response = await api.get(`/categories/${id}`)
  return response.data
}

export const createCategory = async (data: CategoryCreate): Promise<Category> => {
  const response = await api.post('/categories', data)
  return response.data
}

export const updateCategory = async (id: string, data: CategoryUpdate): Promise<Category> => {
  const response = await api.patch(`/categories/${id}`, data)
  return response.data
}

export const deleteCategory = async (id: string): Promise<void> => {
  await api.delete(`/categories/${id}`)
}

export default api

