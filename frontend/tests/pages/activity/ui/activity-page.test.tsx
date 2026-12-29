import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ActivityPage, TransactionPage } from '@pages/activity'
import * as fixtures from '../../../fixtures/activity'
import { api } from '../../../msw/handlers'
import { server } from '../../../msw/server'

function Location() {
  const location = useLocation()
  return <output aria-label="Location">{decodeURIComponent(location.pathname + location.search)}</output>
}

function renderAt(path = '/activity') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/activity/:transactionId" element={<TransactionPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>,
  )
}

type Call = { method: string; path: string; body: unknown }

/** The edits sent, in order. `items` answers `GET /activity` for December (change it to follow the edits). */
function recordEdits(items: { current: unknown[] } = { current: fixtures.decemberActivity }) {
  const calls: Call[] = []
  const record = async (request: Request) => {
    const text = await request.text()
    calls.push({ method: request.method, path: new URL(request.url).pathname.replace(/^\/api/, ''), body: text ? JSON.parse(text) : null })
  }
  server.use(
    http.get(api('/activity'), ({ request }) =>
      HttpResponse.json({ items: fixtures.answerActivity(items.current as never[], new URL(request.url).searchParams) })),
    http.get(api('/activity/:id'), ({ params }) => HttpResponse.json((items.current as { id: string }[]).find((item) => item.id === params.id))),
    http.patch(api('/transactions/:id'), async ({ request }) => { await record(request); return new HttpResponse(null, { status: 200 }) }),
    http.patch(api('/groups/:id'), async ({ request }) => { await record(request); return new HttpResponse(null, { status: 200 }) }),
    http.delete(api('/groups/:id'), async ({ request }) => { await record(request); return new HttpResponse(null, { status: 204 }) }),
  )
  return calls
}

const table = () => screen.findByRole('table')
const location = () => screen.getByRole('status', { name: 'Location' }).textContent
const rowsOf = async () => within(await table()).getAllByRole('row').slice(1)
/** The filters are drawn twice (phone/tablet header, desktop bar): the first set. */
const first = (role: string, name: string | RegExp) => screen.getAllByRole(role, { name })[0]!

/** The `GET /activity` queries sent, in order. */
function recordQueries() {
  const queries: string[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/activity') queries.push(decodeURIComponent(url.search))
  })
  return queries
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 28))
})

afterEach(() => {
  vi.useRealTimers()
  server.events.removeAllListeners()
})

describe('ActivityPage', () => {
  it('lists the month newest first: groups as one row, unreviewed ones asking for a category', async () => {
    renderAt()
    const rows = within(await table()).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('cell')[0]!.textContent)).toEqual(['20 Dec', '15 Dec', '6 Dec', '4 Dec', '1 Dec'])
    expect(rows[2]).toHaveTextContent('NAP Neapolita3 grouped')
    expect(rows[2]).toHaveTextContent('−€13.10')
    expect(rows[1]).toHaveTextContent('RECIBO HETZNER ONLINE GMBH REF 88120')
    expect(within(rows[1]!).getByText('Add category')).toBeInTheDocument()
    // Phone: the same, by day.
    expect(screen.getByRole('region', { name: '20 Dec' })).toHaveTextContent('Café CentralFood & Dining, Wants')
    expect(screen.getByPlaceholderText('Search December')).toBeInTheDocument()
  })

  it('searches what the filters found, accents aside, keeping the search in the URL', async () => {
    const user = userEvent.setup()
    renderAt()
    await table()
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'cafe')
    expect(await rowsOf()).toHaveLength(1)
    expect(location()).toBe('/activity?q=cafe')
    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'zzz')
    expect(screen.getByText('Nothing matches these filters.')).toBeInTheDocument()
  })

  it('picks a preset range: the chip, the search and the query follow', async () => {
    const user = userEvent.setup()
    const queries = recordQueries()
    renderAt()
    await table()
    expect(queries.at(-1)).toBe('?from=2026-12-01&to=2026-12-31')
    await user.click(first('button', 'Date range: December'))
    await user.click(within(screen.getByRole('dialog', { name: 'Date range' })).getByRole('button', { name: 'Last month' }))

    expect(location()).toBe('/activity?from=2026-11-01&to=2026-11-30')
    expect(first('button', 'Date range: November')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search November')).toBeInTheDocument()
    expect(await screen.findByText('No transactions in November.')).toBeInTheDocument()
    expect(queries.at(-1)).toBe('?from=2026-11-01&to=2026-11-30')
  })

  it('takes a custom range, refusing one that ends before it starts', async () => {
    const user = userEvent.setup()
    renderAt()
    await table()
    await user.click(first('button', 'Date range: December'))
    const dialog = screen.getByRole('dialog', { name: 'Date range' })
    await user.click(within(dialog).getByRole('button', { name: 'Custom' }))
    const from = within(dialog).getByLabelText('From')
    const to = within(dialog).getByLabelText('To')
    await user.clear(from)
    await user.type(from, '2026-12-18')
    await user.clear(to)
    await user.type(to, '2026-12-03')
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('From must be on or before To.')

    await user.clear(from)
    await user.type(from, '2026-12-03')
    await user.clear(to)
    await user.type(to, '2026-12-18')
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }))
    expect(location()).toBe('/activity?from=2026-12-03&to=2026-12-18')
    expect(first('button', 'Date range: 3 Dec – 18 Dec')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search')).toBeInTheDocument()
    await waitFor(async () => expect((await rowsOf()).map((row) => (row as HTMLTableRowElement).cells[0]!.textContent)).toEqual(['15 Dec', '6 Dec', '4 Dec']))
  })

  it('shows only expenses or only income', async () => {
    const user = userEvent.setup()
    const queries = recordQueries()
    renderAt()
    await table()
    await user.click(first('button', 'Income'))
    expect(location()).toBe('/activity?type=in')
    expect(queries.at(-1)).toContain('type=in')
    await waitFor(async () => expect((await rowsOf()).map((row) => (row as HTMLTableRowElement).cells[4]!.textContent)).toEqual(['+€15,000.00']))
    await user.click(first('button', 'Expenses'))
    await waitFor(async () => expect(await rowsOf()).toHaveLength(3))
  })

  it('limits the amount, with comma decimals and a check that min ≤ max', async () => {
    const user = userEvent.setup()
    const queries = recordQueries()
    renderAt()
    await table()
    await user.click(first('button', 'Amount'))
    const dialog = screen.getByRole('dialog', { name: 'Amount' })
    await user.type(within(dialog).getByLabelText('Min €'), '100')
    await user.type(within(dialog).getByLabelText('Max €'), '20')
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Min can’t be more than max.')

    await user.clear(within(dialog).getByLabelText('Min €'))
    await user.type(within(dialog).getByLabelText('Min €'), '4,5')
    await user.clear(within(dialog).getByLabelText('Max €'))
    await user.type(within(dialog).getByLabelText('Max €'), '42')
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }))
    expect(location()).toBe('/activity?min=4.5&max=42')
    expect(first('button', 'Amount: €4.50–€42')).toBeInTheDocument()
    expect(queries.at(-1)).toContain('minAmount=4.5&maxAmount=42')
    await waitFor(async () => expect(await rowsOf()).toHaveLength(3))
  })

  it('filters to unreviewed, and clears everything at once', async () => {
    const user = userEvent.setup()
    const queries = recordQueries()
    renderAt('/activity?type=out&q=re')
    await table()
    expect(screen.getByRole('searchbox', { name: 'Search transactions' })).toHaveValue('re')
    expect(first('button', 'Expenses')).toHaveAttribute('aria-pressed', 'true')

    await user.click(first('button', 'Unreviewed'))
    expect(location()).toBe('/activity?type=out&q=re&unreviewed=1')
    expect(queries.at(-1)).toContain('unreviewed=true')
    await waitFor(async () => expect(within((await rowsOf())[0]!).getByRole('link')).toHaveAttribute('href', '/catch-up?item=t-hetzner'))

    await user.click(first('button', 'Clear filters'))
    expect(location()).toBe('/activity')
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
    await waitFor(async () => expect(await rowsOf()).toHaveLength(5))
  })

  it('opens an item that isn’t in the list from its own request', async () => {
    renderAt('/activity/g-nap')
    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('NAP Neapolita')
    renderAt('/activity/nope')
    expect(await screen.findByText('That transaction can’t be found.')).toBeInTheDocument()
  })

  it('opens an unreviewed row in Catch up, and a reviewed one in its page', async () => {
    const user = userEvent.setup()
    renderAt()
    const rows = within(await table()).getAllByRole('row').slice(1)
    await user.click(within(rows[0]!).getByRole('link'))
    expect(location()).toBe('/activity/t-coffee')
    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('Café Central')
    expect(screen.getByText('−€4.50')).toBeInTheDocument()
    expect(screen.getByText('20 Dec 2026')).toBeInTheDocument()
    expect(screen.getByText('Wants · Santander')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to Activity' }))
    expect(location()).toBe('/activity')
    await user.click(within(within(await table()).getAllByRole('row')[2]!).getByRole('link'))
    expect(location()).toBe('/catch-up?item=t-hetzner')
  })

  it('renames on Enter and changes the category with the tree', async () => {
    const user = userEvent.setup()
    const calls = recordEdits()
    renderAt('/activity/t-coffee')
    const title = await screen.findByRole('textbox', { name: 'Name' })
    await user.clear(title)
    await user.type(title, 'Morning coffee{Enter}')
    await waitFor(() => expect(calls).toEqual([{ method: 'PATCH', path: '/transactions/t-coffee', body: { name: 'Morning coffee' } }]))

    await user.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
    await user.click(screen.getByRole('treeitem', { name: /^Housing/ }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(calls.at(-1)).toEqual({ method: 'PATCH', path: '/transactions/t-coffee', body: { categoryId: 'c-housing' } }))
    await waitFor(() => expect(screen.queryByRole('tree')).not.toBeInTheDocument())
  })

  it('unlinks from a group, and dissolves one that would be left with one', async () => {
    const user = userEvent.setup()
    const items = { current: fixtures.decemberActivity as unknown[] }
    const calls = recordEdits(items)
    renderAt('/activity/g-nap')
    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('NAP Neapolita')
    await user.click(screen.getByRole('button', { name: 'Unlink Bizum received' }))
    await waitFor(() => expect(calls).toEqual([{ method: 'PATCH', path: '/groups/g-nap', body: { removeTransactionIds: ['t-bizum-ruiz'] } }]))

    // A group of two: what's left becomes a row of its own, and its page opens.
    items.current = [...fixtures.decemberActivity.filter((item) => item.id !== 'g-salary'), ...fixtures.salaryLegs]
    renderAt('/activity/g-salary')
    await user.click(await screen.findByRole('button', { name: 'Unlink TRANSFERENCIA RECIBIDA // SALARIO NEEDS' }))
    await waitFor(() => expect(calls.at(-1)).toEqual({ method: 'DELETE', path: '/groups/g-salary', body: null }))
    await waitFor(() => expect(screen.getAllByRole('status', { name: 'Location' }).at(-1)).toHaveTextContent('/activity/t-salary-out'))
  })

  it('changes an invoice’s VAT and IRPF set aside, and marks money out as a business expense', async () => {
    const user = userEvent.setup()
    const calls = recordEdits()
    renderAt('/activity/t-invoice')
    const taxes = await screen.findByRole('region', { name: 'Taxes' })
    expect(within(taxes).getByText('Earned €14,150.94 · VAT €2,971.70 (not yours) · IRPF €4,245.28 (€2,122.64 withheld + €2,122.64 set aside)')).toBeInTheDocument()
    await user.click(within(taxes).getByRole('button', { name: 'Change' }))
    const setAside = within(taxes).getByLabelText('IRPF set aside')
    await user.clear(setAside)
    await user.type(setAside, '2000,5')
    await user.click(within(taxes).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls).toEqual([{
      method: 'PATCH', path: '/transactions/t-invoice', body: { invoice: { vat: 2971.7, irpfWithheld: 2122.64, irpfSetAside: 2000.5 } },
    }]))

    renderAt('/activity/t-coffee')
    const coffee = (await screen.findAllByRole('region', { name: 'Taxes' })).at(-1)!
    await user.click(within(coffee).getByLabelText('Business expense'))
    expect(calls).toHaveLength(1)
    await user.click(within(coffee).getByLabelText('Includes VAT'))
    await waitFor(() => expect(calls.at(-1)).toEqual({ method: 'PATCH', path: '/transactions/t-coffee', body: { business: { includesVat: true, deductible: false } } }))
  })

  it('says which reserve a tax payment came from', async () => {
    const paid = { ...fixtures.decemberActivity[1]!, id: 't-aeat', amount: -1260, categoryId: 'c-taxes', tax: { invoice: null, taxPayment: 'irpf', business: null } }
    recordEdits({ current: [paid] })
    renderAt('/activity/t-aeat')
    expect(await screen.findByText('Paid from the IRPF reserve.')).toBeInTheDocument()
  })

  it('shows the API’s message when an edit fails', async () => {
    const user = userEvent.setup()
    server.use(http.patch(api('/transactions/:id'), () => HttpResponse.json({ message: 'That category is archived.' }, { status: 400 })))
    renderAt('/activity/t-coffee')
    await user.click(await screen.findByRole('button', { name: 'Change' }))
    await user.click(screen.getByRole('treeitem', { name: /^Housing/ }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That category is archived.')
  })

  it('opens the details in a drawer on desktop', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('80rem'), media: query, addEventListener() {}, removeEventListener() {} }))
    renderAt()
    const rows = within(await table()).getAllByRole('row').slice(1)
    await user.click(rows[2]!)
    const drawer = screen.getByRole('region', { name: 'Transaction details' })
    expect(location()).toBe('/activity')
    expect(within(drawer).getByRole('textbox', { name: 'Name' })).toHaveValue('NAP Neapolita')
    expect(within(drawer).getByText('3 grouped')).toBeInTheDocument()
    await user.click(within(drawer).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('region', { name: 'Transaction details' })).not.toBeInTheDocument()
  })
})
