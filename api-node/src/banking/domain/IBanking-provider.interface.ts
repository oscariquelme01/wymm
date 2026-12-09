export interface AddBankAccountDTO {
  institutionId: string
  country: string
}

export interface BankData {
  name: string
  country: string
  accountTypes: string[]
  maximumConsentValidity: number // amount in ms till next auth required
}

export interface AccountData {
  id: string
  name: string
  currency: string
  iban: string
  institution: string
}

export interface SessionData {
  validUntil: Date
  sessionId: string
  accountsData: Array<AccountData>
}

export type TransactionDirection = 'CRDT' | 'DBIT'

/**
 * A transaction as the bank reports it, with as little interpretation as
 * possible. Every identity/date field is optional because banks differ in
 * what they send; reconciliation decides what it means.
 */
export interface TransactionData {
  /** Stable per account when present (Enable Banking guarantees it). Often missing until the bank settles the transaction. */
  entryReference?: string
  /** Bank status, e.g. 'BOOK' or 'PDNG'. Some banks report unsettled card payments as 'BOOK' with a future booking date. */
  status: string
  /** Absolute value; the sign lives in `direction`. */
  amount: number
  currency: string
  direction: TransactionDirection
  /** YYYY-MM-DD */
  bookingDate?: string
  /** YYYY-MM-DD */
  valueDate?: string
  /** YYYY-MM-DD */
  transactionDate?: string
  description: string
  creditorName?: string
  debtorName?: string
  counterpartIban?: string
}

export interface GetTransactionsOptions {
  /** Inclusive lower bound (booking date filter on the bank side). */
  from?: Date
}

export interface BalanceData {
  amount: number
  currency: string
  asOf?: Date
}

export interface IBankingProvider {
  listAvailableBanks(): Promise<BankData[]>
  startBankAuth(name: string, country: string): Promise<string>
  authorizeSession(code: string): Promise<SessionData>
  getSessionData(sessionId: string): Promise<SessionData>
  getTransactions(
    accountId: string,
    options?: GetTransactionsOptions
  ): Promise<TransactionData[]>
  getBalance(accountId: string): Promise<BalanceData>
}

export const BANKING_PROVIDER = 'BANKING_PROVIDER'
