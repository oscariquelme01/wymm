import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HomePage } from '@pages/home'
import { api } from '../../../msw/handlers'
import { server } from '../../../msw/server'

function renderHome() {
  return render(<MemoryRouter><HomePage /></MemoryRouter>)
}

/** The query strings the page sent to `path`, in order. */
function recordQueries(path: string) {
  const queries: URLSearchParams[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === `/api${path}`) queries.push(url.searchParams)
  })
  return queries
}

beforeEach(() => {
  // Only Date: timers stay real, so requests and Radix still run.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 15))
})

afterEach(() => {
  vi.useRealTimers()
  server.events.removeAllListeners()
})

describe('HomePage', () => {
  it('shows the total, then accounts by role with Treasury’s available money', async () => {
    renderHome()
    const [phone] = await screen.findAllByRole('region', { name: 'Accounts' })
    await within(phone!).findByText('€17,289.60')

    const titles = within(phone!).getAllByText(/^(Treasury|Needs|Wants)$/).map((element) => element.textContent)
    expect(titles).toEqual(['Treasury', 'Needs', 'Wants'])
    expect(within(phone!).getByText('Sabadell, €10,305.66 available')).toBeInTheDocument()
  })

  it('shows the period’s totals and asks for the month', async () => {
    const summaryQueries = recordQueries('/analytics/summary')
    renderHome()
    const totals = await screen.findByRole('region', { name: 'Totals' })
    await within(totals).findByText('€15,000.00')
    expect(within(totals).getByText('€1,638.52')).toBeInTheDocument()
    expect(within(totals).getByText('€13,361.48')).toHaveClass('text-positive')

    expect(summaryQueries.at(-1)?.get('startDate')).toBe('2026-12-01')
    expect(summaryQueries.at(-1)?.get('endDate')).toBe('2026-12-31')
  })

  it('links to catch up with the count', async () => {
    renderHome()
    expect((await screen.findAllByRole('link', { name: /10 to review/ }))[0]).toHaveAttribute('href', '/catch-up')
  })

  it('hides the catch-up link when there is nothing to review', async () => {
    server.use(http.get(api('/catch-up/count'), () => HttpResponse.json({ count: 0 })))
    renderHome()
    await screen.findAllByText('€17,289.60')
    expect(screen.queryByRole('link', { name: /to review/ })).not.toBeInTheDocument()
  })

  it('draws 13 months of cash flow, the period selected, and shows another month on hover', async () => {
    const user = userEvent.setup()
    renderHome()
    const current = await screen.findByRole('button', { name: 'Dec, income €15,000, expenses €1,639' })
    expect(current).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('button', { name: /, income €/ })).toHaveLength(13)

    await user.hover(screen.getByRole('button', { name: 'Nov, income €1,760, expenses €1,560' }))
    expect(screen.getByText('Net €200')).toBeInTheDocument()
  })

  it('lists spending by root category, largest first', async () => {
    renderHome()
    expect(await screen.findByRole('img', { name: /Food and Dining is the largest at 88 percent/ })).toBeInTheDocument()
    expect(screen.getByText('€514.11')).toBeInTheDocument()
    expect(screen.getByText('€72.28')).toBeInTheDocument()
  })

  it('switches to years: the year’s totals and a yearly series', async () => {
    const user = userEvent.setup()
    const summaryQueries = recordQueries('/analytics/summary')
    const seriesQueries = recordQueries('/analytics/timeseries')
    renderHome()
    await screen.findByRole('button', { name: /^Dec, income/ })

    await user.click(screen.getAllByRole('button', { name: 'Yearly' })[0]!)

    expect(await screen.findByRole('button', { name: '2026, income €61,640, expenses €48,839' })).toBeInTheDocument()
    expect(summaryQueries.at(-1)?.get('startDate')).toBe('2026-01-01')
    expect(seriesQueries.at(-1)?.get('interval')).toBe('year')
  })


  it('opens the accounts manager over Home (tablet and desktop), and closes it', async () => {
    const user = userEvent.setup()
    renderHome()
    await user.click((await screen.findAllByRole('button', { name: 'Manage accounts' }))[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Accounts' })
    expect(await within(dialog).findAllByRole('button', { name: /^What this account is for/ })).toHaveLength(3)
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // Phones go to the page instead.
    expect(screen.getByRole('link', { name: 'Manage accounts' })).toHaveAttribute('href', '/accounts')
  })

  it('offers to retry when the totals fail', async () => {
    const user = userEvent.setup()
    server.use(http.get(api('/analytics/summary'), () => HttpResponse.json({ message: 'boom' }, { status: 500 }), { once: true }))
    renderHome()

    // Totals and spending by category both come from the summary; either retries it.
    const [retry] = await screen.findAllByRole('button', { name: 'Try again' })
    await user.click(retry!)
    await within(await screen.findByRole('region', { name: 'Totals' })).findByText('€15,000.00')
  })
})
