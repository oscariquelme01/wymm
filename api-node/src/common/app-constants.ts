export const APP_MODULES = {
  BANKING: 'banking',
  SESSIONS: 'sessions',
  CATEGORIES: 'categories',
  DEBTS: 'debts',
  SNAPSHOTS: 'snapshots',
  TRANSACTIONS: 'transactions',
  TRANSACTIONS_CATEGORIZATION: 'transactionsCategorization',
  TRANSACTION_GROUPS: 'transactionGroups',
  TRANSACTION_SUGGESTIONS: 'transactionSuggestions',
  TAX_ENTRIES: 'taxEntries',
  PUSH_SUBSCRIPTIONS: 'pushSubscriptions',
  TOKENS: 'tokens',
  ACCOUNTS: 'accounts',
}

export type APP_MODULE = (typeof APP_MODULES)[keyof typeof APP_MODULES]
