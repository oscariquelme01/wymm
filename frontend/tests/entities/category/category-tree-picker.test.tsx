import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CategoryTreePicker, categoryListSchema } from '@entities/category'
import * as fixtures from '../../fixtures/api'

const categories = categoryListSchema.parse(fixtures.categories)

function Picker({ onChange = vi.fn(), highlightedId = null as string | null }) {
  const [value, setValue] = useState<string | null>(null)
  return (
    <CategoryTreePicker
      categories={categories}
      selectable={(category) => category.kind !== 'income'}
      value={value}
      highlightedId={highlightedId}
      onChange={(id) => {
        setValue(id)
        onChange(id)
      }}
    />
  )
}

const row = (name: string) => screen.getByRole('treeitem', { name: new RegExp(`^${name}`) })

describe('CategoryTreePicker', () => {
  it('opens the suggestion’s root and marks it', () => {
    render(<Picker highlightedId="c-groceries" />)
    expect(row('Food & Dining')).toHaveAttribute('aria-expanded', 'true')
    expect(row('Groceries')).toHaveTextContent('Suggested')
    expect(row('Transfers')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('treeitem', { name: /^Income/ })).not.toBeInTheDocument()
  })

  it('selects with a click, and only selects', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Picker onChange={onChange} />)
    await user.click(row('Housing'))
    expect(onChange).toHaveBeenCalledWith('c-housing')
    expect(row('Housing')).toHaveAttribute('aria-selected', 'true')
  })

  it('moves with the arrows, opens and closes, and selects with Enter or Space', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Picker onChange={onChange} />)
    await user.click(screen.getByRole('searchbox', { name: 'Search category' }))
    await user.keyboard('{ArrowDown}')
    expect(row('Food & Dining')).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(row('Food & Dining')).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{ArrowDown}')
    expect(row('Groceries')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('c-groceries')
    await user.keyboard('{ArrowLeft}')
    expect(row('Food & Dining')).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(row('Food & Dining')).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{ArrowDown}{ArrowDown} ')
    expect(onChange).toHaveBeenLastCalledWith('c-housing')
  })

  it('filters by search, and says when nothing matches', async () => {
    const user = userEvent.setup()
    render(<Picker />)
    await user.type(screen.getByRole('searchbox', { name: 'Search category' }), 'lend')
    expect(screen.getAllByRole('treeitem').map((item) => item.textContent)).toEqual(['Transfers', 'Lending'])
    await user.type(screen.getByRole('searchbox', { name: 'Search category' }), 'zzz')
    expect(screen.getByText('No category matches that.')).toBeInTheDocument()
  })
})
