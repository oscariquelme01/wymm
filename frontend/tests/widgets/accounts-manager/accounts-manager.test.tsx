import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountsManager } from '@widgets/accounts-manager'
import { useAccountsStore } from '@entities/account'
import { redirectTo } from '@shared/lib/redirect'
import * as fixtures from '../../fixtures/api'
import { api } from '../../msw/handlers'
import { server } from '../../msw/server'

vi.mock('@shared/lib/redirect', () => ({ redirectTo: vi.fn() }))

const roleTag = (bank: string) => within(screen.getByRole('region', { name: bank })).getByRole('button', { name: /^What this account is for/ })
/** The role shown for `bank`'s account: '' when none. */
const roleOf = (bank: string) => {
  const text = roleTag(bank).textContent ?? ''
  return text === 'Choose a role' ? '' : text.toLowerCase()
}
const pickRole = async (user: ReturnType<typeof userEvent.setup>, bank: string, label: string) => {
  await user.click(roleTag(bank))
  await user.click(await screen.findByRole('menuitemradio', { name: label }))
}

afterEach(() => {
  server.events.removeAllListeners()
})

describe('AccountsManager', () => {
  it('shows IBANs in groups of four, with a button to copy them', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    render(<AccountsManager />)
    expect(await screen.findByText('ES76 2077 0024 0031 0257 5766')).toBeInTheDocument()
    // BBVA sent none: nothing to show.
    expect(screen.getAllByRole('button', { name: 'Copy IBAN' })).toHaveLength(2)
    await user.click(screen.getAllByRole('button', { name: 'Copy IBAN' })[0]!)
    expect(writeText).toHaveBeenCalledWith('ES9121000418450200051332')
    expect(await screen.findByText('Copied')).toBeInTheDocument()
  })

  it('leaves the copy button out when the browser has no clipboard', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    render(<AccountsManager />)
    expect(await screen.findByText('ES91 2100 0418 4502 0005 1332')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy IBAN' })).not.toBeInTheDocument()
  })

  it('asks for Spain’s banks at once, and another country’s when it changes', async () => {
    const user = userEvent.setup()
    const countries: (string | null)[] = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      if (url.pathname.endsWith('/banking/list-banks')) countries.push(url.searchParams.get('country'))
    })
    render(<AccountsManager />)
    await waitFor(() => expect(countries).toEqual(['ES']))
    await user.click(await screen.findByRole('button', { name: /Connect a bank/ }))
    expect(screen.getByRole('searchbox', { name: 'Search banks in Spain' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Abanca' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Country: Spain/ }))
    await user.click(await screen.findByRole('menuitemradio', { name: 'Portugal' }))
    expect(screen.getByRole('searchbox', { name: 'Search banks in Portugal' })).toHaveAttribute('placeholder', 'Search banks in Portugal')
    expect(await screen.findByRole('button', { name: 'Novo Banco' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abanca' })).not.toBeInTheDocument()
    expect(countries).toEqual(['ES', 'PT'])
  })

  it('shows loading rows while the banks come, and says when a country has none', async () => {
    const user = userEvent.setup()
    let release = () => {}
    server.use(http.get(api('/banking/list-banks'), async () => {
      await new Promise<void>((done) => { release = done })
      return HttpResponse.json([])
    }, { once: true }))
    render(<AccountsManager />)
    await user.click(await screen.findByRole('button', { name: /Connect a bank/ }))
    expect(screen.getByLabelText('Loading banks')).toBeInTheDocument()
    release()
    expect(await screen.findByText('No banks found for Spain.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Country: Spain/ }))
    await user.click(await screen.findByRole('menuitemradio', { name: 'Netherlands' }))
    expect(await screen.findByText('No banks found for Netherlands.')).toBeInTheDocument()
  })

  it('lists the accounts with what each is for', async () => {
    render(<AccountsManager />)
    expect(await screen.findByText('Sabadell')).toBeInTheDocument()
    expect(screen.queryByText('Cuenta Expansión')).not.toBeInTheDocument()
    expect(roleOf('Sabadell')).toBe('treasury')
    expect(screen.getAllByRole('button', { name: /^What this account is for/ })).toHaveLength(3)
  })

  it('saves a new role at once', async () => {
    const user = userEvent.setup()
    const bodies: unknown[] = []
    server.use(http.patch(api('/accounts/:id'), async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json({ ...fixtures.accounts[0], role: 'needs' })
    }))
    render(<AccountsManager />)
    await screen.findByText('Santander')
    await pickRole(user, 'Santander', 'Needs')
    expect(roleOf('Santander')).toBe('needs')
    await waitFor(() => expect(bodies).toEqual([{ role: 'needs' }]))
    expect(useAccountsStore.getState().accounts.data?.find((account) => account.id === 'a-wants')?.role).toBe('needs')
  })

  it('puts the role back and says why when the API refuses', async () => {
    const user = userEvent.setup()
    server.use(http.patch(api('/accounts/:id'), () =>
      HttpResponse.json({ statusCode: 409, message: 'Sabadell is already the treasury account: change its role first' }, { status: 409 })))
    render(<AccountsManager />)
    await screen.findByText('BBVA')
    await pickRole(user, 'BBVA', 'Treasury')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sabadell is already the treasury account: change its role first')
    expect(roleOf('BBVA')).toBe('needs')
  })

  it('picks a bank from a search, then sends the browser to its consent page', async () => {
    const user = userEvent.setup()
    const bodies: unknown[] = []
    server.events.on('request:start', async ({ request }) => {
      if (request.url.endsWith('/auth/connect-account')) bodies.push(await request.clone().json())
    })
    render(<AccountsManager />)
    await user.click(await screen.findByRole('button', { name: /Connect a bank/ }))
    expect(screen.getByRole('heading', { name: 'Choose your bank' })).toBeInTheDocument()
    await screen.findByRole('button', { name: 'Abanca' })
    await user.type(screen.getByRole('searchbox', { name: 'Search banks in Spain' }), 'CA')
    expect(screen.getAllByRole('button', { name: /^(Abanca|BBVA|CaixaBank|Ibercaja|Santander)$/ }).map((button) => button.textContent))
      .toEqual(['Abanca', 'CaixaBank', 'Ibercaja'])
    await user.type(screen.getByRole('searchbox', { name: 'Search banks in Spain' }), 'zz')
    expect(screen.getByText('No bank matches that.')).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: 'Search banks in Spain' }))
    await user.click(screen.getByRole('button', { name: 'CaixaBank' }))

    expect(screen.getByRole('heading', { name: 'Connect CaixaBank' })).toBeInTheDocument()
    expect(screen.getByText('You’ll sign in on CaixaBank’s own page and approve access. WIMM can read balances and transactions. It can’t move money.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue to CaixaBank' }))
    await waitFor(() => expect(redirectTo).toHaveBeenCalledWith('https://bank.example/consent?ref=abc'))
    expect(bodies).toEqual([{ institutionId: 'CaixaBank', country: 'ES' }])
  })

  it('goes back step by step', async () => {
    const user = userEvent.setup()
    render(<AccountsManager />)
    await user.click(await screen.findByRole('button', { name: /Connect a bank/ }))
    await user.click(await screen.findByRole('button', { name: 'BBVA' }))
    await user.click(screen.getByRole('button', { name: 'Back to banks' }))
    expect(screen.getByRole('heading', { name: 'Choose your bank' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to accounts' }))
    expect(await screen.findByText('Sabadell')).toBeInTheDocument()
  })

  it('shows the API’s message when connecting fails, and when the banks don’t load', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(api('/banking/list-banks'), () => HttpResponse.json({ message: 'boom' }, { status: 500 }), { once: true }),
      http.post(api('/auth/connect-account'), () => HttpResponse.json({ message: 'The bank is down.' }, { status: 502 })),
    )
    render(<AccountsManager />)
    await user.click(await screen.findByRole('button', { name: /Connect a bank/ }))
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await user.click(await screen.findByRole('button', { name: 'Santander' }))
    await user.click(screen.getByRole('button', { name: 'Continue to Santander' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The bank is down.')
  })

  it('in mock mode, connects on the spot and shows the new account', async () => {
    const user = userEvent.setup()
    vi.stubEnv('MODE', 'mock')
    render(<AccountsManager />)
    await user.click(await screen.findByRole('button', { name: /Connect a bank/ }, { timeout: 2000 }))
    await user.click(await screen.findByRole('button', { name: 'Revolut' }, { timeout: 2000 }))
    await user.click(screen.getByRole('button', { name: 'Continue to Revolut' }))
    expect(await screen.findByText('Connected just now', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(roleOf('Revolut')).toBe('')
    expect(redirectTo).not.toHaveBeenCalledWith(expect.stringContaining('revolut'))
  })
})
