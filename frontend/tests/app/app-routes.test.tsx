import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from '@app/routes/app-router'

function renderAt(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
}

describe('AppRoutes', () => {
  it('opens the page for the path, with the nav around it', () => {
    renderAt('/catch-up')
    expect(screen.getByRole('heading', { name: 'Catch up' })).toBeInTheDocument()
    // Sidebar, rail and tab bar are all in the DOM; CSS shows one per screen size.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(3)
  })

  it('marks the current section in the nav', () => {
    renderAt('/activity/abc')
    const [sidebar] = screen.getAllByRole('navigation', { name: 'Main' })
    expect(within(sidebar!).getByRole('link', { name: /Activity/ })).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar!).getByRole('link', { name: /Home/ })).not.toHaveAttribute('aria-current')
  })

  it('counts Accounts as part of Home in the nav', () => {
    renderAt('/accounts')
    const [sidebar] = screen.getAllByRole('navigation', { name: 'Main' })
    expect(within(sidebar!).getByRole('link', { name: /Home/ })).toHaveClass('text-foreground')
    expect(screen.getByRole('heading', { name: 'Accounts' })).toBeInTheDocument()
  })

  it('shows not found for unknown paths', () => {
    renderAt('/nope')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
