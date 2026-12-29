# How totals are computed

- **The category decides, not the direction.** Each static root category has a kind: `expense`, `income` or `excluded`. Your own categories inherit it from their root. Amounts are signed: money in is positive, money out is negative.
- **A row outside a group** counts on its own date, in its category:
  - **Expense category:** counts as spending. Money in here (a Bizum or refund) *reduces* spending.
  - **Income category:** counts as income.
  - **Excluded category** (Transfers, Savings & Investments): counts as neither.
- **A group** (a dinner with its Bizums, a purchase with its refund) counts as one unit:
  - It counts on its **main transaction's date**: the one you picked, otherwise the largest amount.
  - It counts in the group's category; its members' own categories are ignored while they're grouped.
  - **Total < 0** is spending, **total > 0** is income, and **0** counts as nothing.
- **Unreviewed:** uncategorized rows, uncategorized groups and non-EUR amounts never count as income or spending. They're reported separately as `unreviewed`.
- **Hidden rows:** rows the bank stopped returning (`missingSince`) don't count at all.
- **Transfers between your own accounts** are grouped into Transfers automatically. That only happens when the pair is unambiguous: opposite signs, same amount and currency, at most 3 days apart, neither leg already grouped.
- **Catch-up count:** what's waiting for review. One item per uncategorized ungrouped row, plus one per uncategorized group (members' own categories don't matter). Hidden rows don't count. All accounts, all time. Unknown categories and non-EUR amounts are still `unreviewed` in totals, but aren't catch-up items.
- **API:**
  - `GET /analytics/summary?startDate&endDate&categoryId` returns income, spending, net, excluded, unreviewed and per-category totals. A category's totals include its subcategories.
  - `GET /analytics/timeseries?...&interval=day|week|month|year` returns one point per bucket with data, oldest first. Buckets start on the day, the Monday, the 1st of the month or January 1st.
  - `GET /catch-up/count` returns `{ count }`; `GET /catch-up` lists the same items, oldest first. `POST /catch-up/:id/resolve` (a category, or "pays back" an expense) and `POST /catch-up/:id/undo` return `{ left }`.
- **Code:** the rules are in `api-node/src/analytics/domain/units.ts`, and the spec's examples are tested in `units.spec.ts`.
