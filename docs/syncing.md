# Syncing

- **When:** twice a day (cron, 00:00 and 12:00), or manually via `POST /accounts/sync-accounts` or `POST /accounts/:id/sync`.
- **What:** each account fetches the last **14 days** from Enable Banking, or the last **90 days** on Sundays (Europe/Madrid). No sync state is stored.
- **Identity:** a transaction is matched by the bank's `entry_reference` when it has one; otherwise by a fingerprint (date, direction, amount, currency, normalized description). A row without an ID gets it attached when the bank sends one later, keeping its categorization.
- **Changed amounts:** a row without an ID that disappears while a near-identical one appears (same direction/currency, ±3 days, 0.2–2× amount, similar description) is treated as the same transaction and updated in place.
- **Disappearing rows:** rows without an ID, or pending ones, that the bank stops returning are hidden from totals and deleted after 3 days. Rows with an ID that are booked are never deleted.
- **Dates:** analytics use the date it happened (`value_date`, else `transaction_date`, else `booking_date`). All three are stored.
- **Failures:** each account syncs in its own DB transaction; a failure (e.g. a 429 rate limit) leaves that account untouched and is retried by the next sync.
- **Dry run:** `scripts/sync-dry-run.ts` prints what a sync would do without writing anything (still uses bank requests).
- **Code:** `transactions/domain/reconciliation/` (pure logic) and `accounts/application/sync-accounts.use-case.ts`.
