import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { TreasuryPage } from '@pages/treasury'
import * as catchUp from '../../../fixtures/catch-up'
import { api } from '../../../msw/handlers'
import { server } from '../../../msw/server'

const entry = (n: number) => ({
  id: `e-${n}`, date: `2026-12-${String(28 - (n % 28)).padStart(2, '0')}`, type: 'irpf_set_aside', tax: 'irpf', amount: 10 + n, transactionId: `t-${n}`, label: `Invoice ${n}`,
})

const renderPage = () => render(<MemoryRouter><TreasuryPage /></MemoryRouter>)

describe('TreasuryPage', () => {
  it('draws the balance, this year and each month, as bars with their numbers in words', async () => {
    const user = userEvent.setup()
    renderPage()
    const available = await screen.findByRole('region', { name: 'Available' })
    expect(within(available).getByRole('img')).toHaveAccessibleName('Balance €15,400.00: available €12,277.36, VAT €1,000.00, IRPF €2,122.64')
    expect(within(available).getByText('Sabadell · balance €15,400.00')).toBeInTheDocument()
    expect(within(available).getByText('6%')).toBeInTheDocument()

    const year = screen.getByRole('region', { name: 'This year' })
    // IRPF: 5,550 withheld + 5,550 set aside − 360 deductions; kept is what's left after it and Autónomo.
    expect(within(year).getAllByRole('img')[0]).toHaveAccessibleName('Earned €37,000.00: You kept €22,621.75, IRPF €10,740.00, Autónomo €3,638.25')
    expect(within(year).getByText('VAT isn’t yours: collected €7,770.00 · paid €3,360.00')).toBeInTheDocument()

    const chart = screen.getByRole('region', { name: 'By month' })
    expect(within(chart).getAllByRole('button')).toHaveLength(12)
    expect(within(chart).getByRole('button', { pressed: true })).toHaveAccessibleName(/^Dec/)
    await user.hover(within(chart).getByRole('button', { name: /^Feb/ }))
    expect(within(chart).getByText('Kept €22,953')).toBeInTheDocument()
  })

  it('shows the bar fully reserved, and by how much, when the reserves are more than the balance', async () => {
    server.use(http.get(api('/treasury'), () => HttpResponse.json({ ...catchUp.treasury, balance: 2000, available: -1122.64 })))
    renderPage()
    expect(await screen.findByText('The reserves are short by €1,122.64.')).toBeInTheDocument()
  })

  it('pages the history 20 at a time, newest first', async () => {
    const user = userEvent.setup()
    const all = Array.from({ length: 25 }, (_, n) => entry(n))
    const asked: (string | null)[] = []
    server.use(http.get(api('/treasury/entries'), ({ request }) => {
      const before = new URL(request.url).searchParams.get('before')
      asked.push(before)
      const start = before ? all.findIndex((item) => item.id === before) + 1 : 0
      return HttpResponse.json({ items: all.slice(start, start + 20), hasMore: start + 20 < all.length })
    }))
    renderPage()
    const history = await screen.findByRole('region', { name: 'History' })
    await waitFor(() => expect(within(history).getAllByRole('listitem')).toHaveLength(20))
    expect(within(history).getAllByRole('listitem')[0]).toHaveTextContent('Invoice 0· Set aside for IRPF')
    await user.click(within(history).getByRole('button', { name: 'Show more' }))
    await waitFor(() => expect(within(history).getAllByRole('listitem')).toHaveLength(25))
    expect(asked).toEqual([null, 'e-19'])
    expect(within(history).queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })

  it('adjusts a reserve with a signed amount and a note', async () => {
    const user = userEvent.setup()
    const sent: unknown[] = []
    server.use(http.post(api('/treasury/adjustments'), async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ ...catchUp.treasury, reserves: { vat: 879.5, irpf: 2122.64 }, available: 12397.86 })
    }))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Adjust the VAT reserve' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter how much')
    await user.type(screen.getByLabelText('Amount'), '−120,50')
    await user.type(screen.getByLabelText('Note (optional)'), 'Gestoría')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent).toEqual([{ tax: 'vat', amount: -120.5, note: 'Gestoría' }]))
    expect((await screen.findAllByText('€12,397.86')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('€879.50').length).toBeGreaterThan(0)
  })

  it('asks to pick a Treasury account when there’s none', async () => {
    server.use(http.get(api('/treasury'), () => HttpResponse.json({ ...catchUp.treasury, accountId: null, institution: null, balance: null, available: null })))
    renderPage()
    expect(await screen.findByRole('link', { name: 'Pick which account is your Treasury' })).toHaveAttribute('href', '/accounts')
  })
})
