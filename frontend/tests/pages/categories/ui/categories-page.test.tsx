import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CategoriesPage } from '@pages/categories'
import { api } from '../../../msw/handlers'
import { server } from '../../../msw/server'

type Call = { method: string; path: string; body: unknown }

/** The requests to `/categories…` and `/analytics/summary`, in order. */
function recordRequests() {
  const calls: Call[] = []
  server.events.on('request:start', async ({ request }) => {
    const url = new URL(request.url)
    if (!/^\/api\/(categories|analytics\/summary)/.test(url.pathname)) return
    const text = request.method === 'GET' || request.method === 'DELETE' ? '' : await request.clone().text()
    calls.push({ method: request.method, path: url.pathname.replace(/^\/api/, '') + url.search, body: text ? JSON.parse(text) : null })
  })
  return calls
}

const renderPage = () => render(<MemoryRouter><CategoriesPage /></MemoryRouter>)
const row = (name: string) => screen.getByRole('rowheader', { name: new RegExp(`^${name}`) }).closest('[role="row"]') as HTMLElement

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 28))
})

afterEach(() => {
  vi.useRealTimers()
  server.events.removeAllListeners()
})

describe('CategoriesPage', () => {
  it('shows each root and its children, and this month’s money', async () => {
    const calls = recordRequests()
    renderPage()
    await within(await screen.findByRole('table', { name: 'Categories' })).findAllByText('€514.11')
    expect(screen.getByRole('columnheader', { name: 'December' })).toBeInTheDocument()
    expect(within(row('Food & Dining')).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['€514.11', '+Add child'])
    expect(within(row('Groceries')).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['€200.00', 'Edit'])
    expect(within(row('Income')).getAllByText('€15,000.00')[0]).toBeInTheDocument()
    expect(within(row('Transfers')).getAllByRole('cell')[0]).toHaveTextContent('')
    expect(calls.find((call) => call.path.startsWith('/analytics/summary'))?.path).toBe('/analytics/summary?startDate=2026-12-01&endDate=2026-12-31')
  })

  it('adds a child under a root with Enter, and refreshes the categories', async () => {
    const user = userEvent.setup()
    const calls = recordRequests()
    renderPage()
    await screen.findAllByText('€514.11')
    await user.click(screen.getByRole('button', { name: 'Add a category under Food & Dining' }))
    await user.type(screen.getByRole('textbox', { name: 'New category under Food & Dining' }), 'Coffee{Enter}')
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument())
    expect(calls.filter((call) => call.method !== 'GET')).toEqual([{ method: 'POST', path: '/categories', body: { name: 'Coffee', parentId: 'c-food_dining' } }])
    expect(calls.filter((call) => call.method === 'GET' && call.path === '/categories')).toHaveLength(2)
  })

  it('leaves the new row with Esc or Cancel', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findAllByText('€514.11')
    await user.click(screen.getByRole('button', { name: 'Add a category under Housing' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add a category under Housing' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('renames the user’s own categories', async () => {
    const user = userEvent.setup()
    const calls = recordRequests()
    renderPage()
    await screen.findAllByText('€514.11')
    expect(screen.queryByRole('button', { name: 'Edit Food & Dining' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit Groceries' }))
    const field = screen.getByRole('textbox', { name: 'Rename Groceries' })
    expect(field).toHaveValue('Groceries')
    await user.clear(field)
    await user.type(field, 'Supermarket')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.filter((call) => call.method !== 'GET')).toEqual([
      { method: 'PATCH', path: '/categories/c-groceries', body: { name: 'Supermarket' } },
    ]))
  })

  it('deletes only after confirming, saying where the transactions go', async () => {
    const user = userEvent.setup()
    const calls = recordRequests()
    renderPage()
    await screen.findAllByText('€514.11')
    await user.click(screen.getByRole('button', { name: 'Edit Groceries' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete Groceries? Its transactions move to Food & Dining.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    expect(calls.filter((call) => call.method === 'DELETE')).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(within(screen.getByRole('group', { name: 'Delete Groceries' })).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls.filter((call) => call.method === 'DELETE')).toEqual([{ method: 'DELETE', path: '/categories/c-groceries', body: null }]))
    // The month's money is asked for again: the transactions moved.
    await waitFor(() => expect(calls.filter((call) => call.path.startsWith('/analytics/summary'))).toHaveLength(2))
  })

  it('shows the API’s message and keeps the row open', async () => {
    const user = userEvent.setup()
    server.use(http.post(api('/categories'), () => HttpResponse.json({ statusCode: 400, message: ['name should not be empty'] }, { status: 400 })))
    renderPage()
    await screen.findAllByText('€514.11')
    await user.click(screen.getByRole('button', { name: 'Add a category under Transfers' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('name should not be empty')
    expect(screen.getByRole('textbox', { name: 'New category under Transfers' })).toBeInTheDocument()
  })
})
