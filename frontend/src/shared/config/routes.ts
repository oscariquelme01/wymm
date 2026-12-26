/** Every route's path, for the router, the nav and links between pages. */
export const routes = {
  home: '/',
  catchUp: '/catch-up',
  activity: '/activity',
  transaction: (id = ':transactionId') => `/activity/${id}`,
  treasury: '/treasury',
  categories: '/categories',
  accounts: '/accounts',
} as const
