// Catch-up API responses for tests (`GET /catch-up`, payback candidates), in the
// API's shapes. Independent of the `*.mock.ts` data behind `npm run dev:mock`.

const wants = { id: 'a-wants', institution: 'Santander', role: 'wants' }
const treasuryAccount = { id: 'a-treasury', institution: 'Sabadell', role: 'treasury' }
const needs = { id: 'a-needs', institution: 'BBVA', role: 'needs' }

const transaction = (id: string, date: string, amount: number, description: string, account: object, proposal: object | null = null) => ({
  id, kind: 'transaction', date, amount, description, name: null, account, members: [], proposal,
})
const guess = (name: string | null, categoryId: string | null, confidence: string, reasoning: string) => ({ name, categoryId, confidence, reasoning })

/** Oldest first, as the API sends them: sure, likely and unsure guesses, no guess, a group, a Bizum. */
export const catchUpItems = [
  transaction('t-coffee', '2026-12-02', -4.5, 'PAGO MOVIL EN CAFE CENTRAL, MADRID ES', wants, guess('Café Central', 'c-food_dining', 'high', 'A café')),
  transaction('t-bizum', '2026-12-04', 13.1, 'BIZUM DE A. RUIZ CONCEPTO: Pizza', wants),
  transaction('t-hosting', '2026-12-06', -42, 'RECIBO HOSTING SL REF 1234', treasuryAccount, guess('Hosting SL', 'c-utilities', 'medium', 'Sounds like web hosting')),
  transaction('t-amazon', '2026-12-08', -30, 'COMPRA AMAZON* 123, AMAZON.ES', wants, guess(null, null, 'low', 'Marketplace: no idea what was bought')),
  transaction('t-invoice', '2026-12-10', 3180, 'TRANSFERENCIA RECIBIDA // FRA 2026-020', treasuryAccount, guess('Invoice 020', 'c-income', 'high', 'Quotes an invoice')),
  {
    id: 'g-shop', kind: 'group', date: '2026-12-21', amount: -150, description: 'PAGO CON TARJETA // TIENDA', name: null, account: needs,
    members: [
      { id: 't-shop', date: '2026-12-21', amount: -189, description: 'PAGO CON TARJETA // TIENDA', name: null },
      { id: 't-shop-back', date: '2026-12-22', amount: 39, description: 'DEVOLUCION // TIENDA', name: 'Return' },
    ],
    proposal: guess('Tienda', 'c-housing', 'low', 'Maybe furniture'),
  },
]

export const paybackCandidates = [
  { transactionId: 't-nap', groupId: 'g-nap', name: 'NAP Neapolita', date: '2026-12-06', amount: -26.2, paybacks: 1 },
  { transactionId: 't-jesus', groupId: null, name: 'Bizum to Jesús', date: '2026-12-03', amount: -13, paybacks: 0 },
]
