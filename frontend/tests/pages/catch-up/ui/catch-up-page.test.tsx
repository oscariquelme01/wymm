import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCatchUpCountStore } from '@entities/catch-up'
import { CatchUpPage } from '@pages/catch-up'
import * as catchUp from '../../../fixtures/catch-up'
import { api } from '../../../msw/handlers'
import { server } from '../../../msw/server'

function renderPage(path = '/catch-up') {
  return render(<MemoryRouter initialEntries={[path]}><CatchUpPage /></MemoryRouter>)
}

type Call = { id: string; body: unknown }

/** Resolve and undo calls, answering `left` like the API: one fewer per resolve, back up on undo. */
function recordCommands() {
  const resolved: Call[] = []
  const undone: string[] = []
  let left = catchUp.catchUpItems.length
  server.use(
    http.post(api('/catch-up/:id/resolve'), async ({ params, request }) => {
      resolved.push({ id: String(params.id), body: await request.json() })
      return HttpResponse.json({ left: --left })
    }),
    http.post(api('/catch-up/:id/undo'), ({ params }) => {
      undone.push(String(params.id))
      return HttpResponse.json({ left: ++left })
    }),
  )
  return { resolved, undone }
}

const card = () => screen.getByRole('article')
const showsCard = (amount: string) => screen.findByRole('heading', { level: 2, name: amount })
const noTax = { invoice: null, taxPayment: null, business: null }
const category = (categoryId: string, name: string | null = null, tax: object = {}) => ({ name, categoryId, paybackOf: null, ...noTax, ...tax })
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const blur = () => (document.activeElement as HTMLElement | null)?.blur()

/** A touch drag across the card, `distance` px (positive: right). */
function swipe(distance: number) {
  const target = card().parentElement!
  const at = (clientX: number) => ({ pointerId: 1, pointerType: 'touch', clientX, clientY: 100, isPrimary: true })
  fireEvent.pointerDown(target, at(20))
  fireEvent.pointerMove(target, at(40))
  fireEvent.pointerMove(target, at(20 + distance))
  fireEvent.pointerUp(target, at(20 + distance))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 28))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('CatchUpPage', () => {
  it('shows the oldest item with the LLM’s category, and files it with Enter', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage()
    await showsCard('−€4.50')
    expect(screen.getByText('1 of 6')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Café Central')
    expect(within(card()).getByText('Wants · Santander · 2 Dec')).toBeInTheDocument()
    expect(within(card()).getByText('Food & Dining')).toBeInTheDocument()
    expect(within(card()).getByText('A café')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()

    await user.keyboard('{Enter}')
    await showsCard('+€13.10')
    expect(screen.getByText('2 of 6')).toBeInTheDocument()
    await waitFor(() => expect(resolved).toEqual([{ id: 't-coffee', body: category('c-food_dining', 'Café Central') }]))
    await waitFor(() => expect(useCatchUpCountStore.getState().count.data).toBe(5))
  })

  it('swipes right to accept and left to put off; a short drag snaps back', async () => {
    const { resolved } = recordCommands()
    renderPage('/catch-up?item=t-hosting')
    await showsCard('−€42.00')

    swipe(200)
    await showsCard('−€30.00')
    await waitFor(() => expect(resolved).toEqual([{ id: 't-hosting', body: category('c-utilities', 'Hosting SL') }]))

    swipe(-200)
    await showsCard('+€3,180.00')
    swipe(30)
    await wait(250)
    expect(screen.getByRole('heading', { level: 2, name: '+€3,180.00' })).toBeInTheDocument()
    expect(resolved).toHaveLength(1)
  })

  it('shows the tree for an unsure guess, marked Suggested; picking selects, Confirm files', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage('/catch-up?item=g-shop')
    await showsCard('−€150.00')
    expect(within(card()).getByText('Not sure — check this')).toBeInTheDocument()
    expect(within(card()).getByText('2 grouped')).toBeInTheDocument()
    expect(within(card()).getByText('Return')).toBeInTheDocument()
    expect(screen.getByRole('treeitem', { name: /^Housing/ })).toHaveTextContent('Suggested')
    expect(screen.getByRole('button', { name: 'Pick a category' })).toBeDisabled()

    await user.keyboard('{Enter}')
    swipe(200)
    await wait(250)
    expect(resolved).toEqual([])

    await user.click(screen.getByRole('treeitem', { name: /^Housing/ }))
    expect(resolved).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved).toEqual([{ id: 'g-shop', body: category('c-housing', 'Tienda') }]))
  })

  it('asks for a category when the LLM couldn’t tell, with a search over the tree', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage('/catch-up?item=t-amazon')
    await showsCard('−€30.00')
    expect(within(card()).getByText(/Can’t tell from the description/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('')
    expect(screen.queryByRole('treeitem', { name: /^Income/ })).not.toBeInTheDocument()

    await user.type(screen.getByRole('searchbox', { name: 'Search category' }), 'groc')
    await user.click(screen.getByRole('treeitem', { name: /^Groceries/ }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved).toEqual([{ id: 't-amazon', body: category('c-groceries') }]))
  })

  it('changes a sure guess in the tree, and Esc goes back to it', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage()
    await showsCard('−€4.50')
    const hints = () => within(screen.getByRole('list', { name: 'Keyboard shortcuts' })).queryByText('close')
    expect(hints()).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change' }))
    expect(hints()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pick a category' })).toBeDisabled()
    await user.click(screen.getByRole('treeitem', { name: /^Housing/ }))
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tree')).not.toBeInTheDocument()
    expect(hints()).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved).toEqual([{ id: 't-coffee', body: category('c-food_dining', 'Café Central') }]))
  })

  it('leaves the title with Esc when nothing is open, so the deck keys work again', async () => {
    const user = userEvent.setup()
    renderPage()
    await showsCard('−€4.50')
    const title = screen.getByRole('textbox', { name: 'Name' })
    await user.click(title)
    await user.keyboard('{Escape}')
    expect(title).not.toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('2 of 6')).toBeInTheDocument()
  })

  it('edits the name in the title; deck keys stay out of it, Enter confirms', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage()
    await showsCard('−€4.50')
    const title = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(title)
    await user.type(title, 'Coffee z{ArrowLeft}{ArrowRight}')
    expect(screen.getByRole('heading', { level: 2, name: '−€4.50' })).toBeInTheDocument()
    expect(title).toHaveValue('Coffee z')
    await user.type(title, '{Backspace}{Backspace}{Enter}')
    await showsCard('+€13.10')
    await waitFor(() => expect(resolved).toEqual([{ id: 't-coffee', body: category('c-food_dining', 'Coffee') }]))
  })

  it('Enter in the title of a card that isn’t ready just leaves the title', async () => {
    const user = userEvent.setup()
    renderPage('/catch-up?item=t-amazon')
    await showsCard('−€30.00')
    const title = screen.getByRole('textbox', { name: 'Name' })
    await user.type(title, 'Cables{Enter}')
    expect(title).not.toHaveFocus()
    expect(screen.getByRole('heading', { level: 2, name: '−€30.00' })).toBeInTheDocument()
  })

  it('links money in to the expense it pays back, shown as a receipt', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage('/catch-up?item=t-bizum')
    await showsCard('+€13.10')
    await user.click(screen.getByRole('button', { name: /^Payback or refund/ }))
    expect(screen.getByRole('button', { name: 'Pick an expense' })).toBeDisabled()

    const nap = await screen.findByRole('button', { name: 'NAP Neapolita, 6 Dec, 1 payback so far, −€26.20' })
    expect(screen.getByRole('button', { name: /^Bizum to Jesús/ })).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search your expenses' }), 'nap')
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Bizum to Jesús/ })).not.toBeInTheDocument())

    await user.click(nap)
    expect(nap).toHaveAttribute('aria-pressed', 'true')
    expect(within(card()).getByText('Now costs you')).toBeInTheDocument()
    expect(within(card()).getByText('€13.10')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved).toEqual([{ id: 't-bizum', body: { name: null, categoryId: null, paybackOf: 't-nap', ...noTax } }]))
  })

  it('goes back from the expense picker to the categories', async () => {
    const user = userEvent.setup()
    renderPage('/catch-up?item=t-bizum')
    await showsCard('+€13.10')
    await user.click(screen.getByRole('button', { name: /^Payback or refund/ }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('tree', { name: 'Category' })).toBeInTheDocument()
  })

  it('puts cards off with ← until only those are left, then deals them again', async () => {
    const user = userEvent.setup()
    renderPage()
    await showsCard('−€4.50')
    for (let index = 0; index < catchUp.catchUpItems.length; index++) await user.keyboard('{ArrowLeft}')

    expect(screen.getByRole('heading', { name: 'That’s it for now' })).toBeInTheDocument()
    expect(screen.getByText('6 are still waiting for you.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Review them now' }))
    await showsCard('−€4.50')
  })

  it('undoes with Z: the confirmed card comes back as it was', async () => {
    const user = userEvent.setup()
    const { undone } = recordCommands()
    renderPage()
    await showsCard('−€4.50')
    const title = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(title)
    await user.type(title, 'Coffee')
    blur()
    await user.keyboard('{Enter}')
    await showsCard('+€13.10')

    await user.keyboard('z')
    await showsCard('−€4.50')
    await waitFor(() => expect(undone).toEqual(['t-coffee']))
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Coffee')
    await waitFor(() => expect(useCatchUpCountStore.getState().count.data).toBe(6))
  })

  it('says how many were reviewed when nothing is left', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(api('/catch-up'), () => HttpResponse.json({ items: catchUp.catchUpItems.filter((item) => ['t-coffee', 't-invoice'].includes(item.id)) })),
      http.post(api('/catch-up/:id/resolve'), () => HttpResponse.json({ left: 0 })),
    )
    renderPage()
    await showsCard('−€4.50')
    await user.keyboard('{Enter}')
    await showsCard('+€3,180.00')
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('heading', { name: 'You’re all caught up' })).toHaveFocus()
    expect(screen.getByText('2 reviewed')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See December' })).toHaveAttribute('href', '/')
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
  })

  it('brings the card back with the API’s message when filing fails', async () => {
    const user = userEvent.setup()
    server.use(http.post(api('/catch-up/:id/resolve'), () => HttpResponse.json({ message: 'That category is archived.' }, { status: 400 })))
    renderPage()
    await showsCard('−€4.50')
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('That category is archived.')
    expect(screen.getByRole('heading', { level: 2, name: '−€4.50' })).toBeInTheDocument()
  })

  it('files money into Treasury as an invoice in one gesture, VAT and IRPF changeable', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage('/catch-up?item=t-invoice')
    await showsCard('+€3,180.00')
    expect(within(card()).getByText('Earned €3,000.00 · VAT €630.00 (not yours) · IRPF €900.00 (€450.00 withheld + €450.00 set aside)')).toBeInTheDocument()
    expect(within(card()).getByText('€2,100.00')).toBeInTheDocument()

    await user.click(within(card()).getByRole('button', { name: 'Change' }))
    const vat = within(card()).getByLabelText('VAT')
    await user.clear(vat)
    await user.type(vat, '600,50')
    expect(within(card()).getByText('€2,129.50')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved).toEqual([{
      id: 't-invoice', body: category('c-income', 'Invoice 020', { invoice: { vat: 600.5, irpfWithheld: 450, irpfSetAside: 450 } }),
    }]))
  })

  it('asks what money out of Treasury paid: a tax from its reserve, Autónomo, or a transfer', async () => {
    const user = userEvent.setup()
    const { resolved, undone } = recordCommands()
    server.use(http.get(api('/catch-up'), () => HttpResponse.json({ items: catchUp.treasuryPayments })))
    renderPage()
    await showsCard('−€1,260.00')
    expect(await within(card()).findByRole('button', { name: /^VAT Reserve €1,000.00/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pick one' })).toBeDisabled()
    await user.click(within(card()).getByRole('button', { name: /^VAT/ }))
    expect(within(card()).getByText('The VAT reserve is short by €260.00.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await showsCard('−€330.75')
    await user.click(within(card()).getByRole('button', { name: /^Autónomo/ }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await showsCard('−€500.00')
    await user.click(within(card()).getByRole('button', { name: /^Transfer/ }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved.map((call) => [call.id, (call.body as { categoryId: string }).categoryId, (call.body as { taxPayment: string }).taxPayment])).toEqual([
      ['t-aeat', 'c-taxes', 'vat'], ['t-tgss', 'c-taxes', null], ['t-to-needs', 'c-transfers', null],
    ]))

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await showsCard('−€500.00')
    await waitFor(() => expect(undone).toEqual(['t-to-needs']))
  })

  it('marks other money out as a business expense', async () => {
    const user = userEvent.setup()
    const { resolved } = recordCommands()
    renderPage('/catch-up?item=t-hosting')
    await showsCard('−€42.00')
    await user.click(within(card()).getByLabelText('Business expense'))
    await user.click(within(card()).getByLabelText('Includes VAT'))
    await user.click(within(card()).getByLabelText('Deductible'))
    expect(within(card()).getByText('VAT reserve −€7.29 · IRPF reserve −€10.41')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(resolved).toEqual([{
      id: 't-hosting', body: category('c-utilities', 'Hosting SL', { business: { includesVat: true, deductible: true } }),
    }]))
  })

  it('offers to retry when the queue fails to load', async () => {
    const user = userEvent.setup()
    server.use(http.get(api('/catch-up'), () => HttpResponse.json({ message: 'boom' }, { status: 500 }), { once: true }))
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await showsCard('−€4.50')
  })
})
