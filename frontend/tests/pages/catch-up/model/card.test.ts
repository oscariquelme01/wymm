import { describe, expect, it } from 'vitest'
import { categoryListSchema } from '@entities/category'
import { backToFront, isPicking, isSure, primaryAction, proposedCategory, resolveBody, titleOf } from '@pages/catch-up/model/card'
import { catchUpListSchema, type CatchUpItem } from '@pages/catch-up/model/catch-up.schema'
import * as fixtures from '../../../fixtures/api'
import * as catchUp from '../../../fixtures/catch-up'

const categories = categoryListSchema.parse(fixtures.categories)
const items = catchUpListSchema.parse({ items: catchUp.catchUpItems }).items
const item = (id: string) => items.find((entry) => entry.id === id)!
const category = (categoryId: string) => ({ kind: 'category', categoryId }) as const
const withGuess = (base: CatchUpItem, categoryId: string | null): CatchUpItem =>
  ({ ...base, proposal: { name: null, categoryId, confidence: 'high', reasoning: '' } })
const nap = catchUp.paybackCandidates[0]!

describe('titleOf', () => {
  it('is the typed name, else the user’s earlier name, else the model’s', () => {
    expect(titleOf(item('t-coffee'), {})).toBe('Café Central')
    expect(titleOf(item('t-coffee'), { name: '' })).toBe('')
    expect(titleOf({ ...item('t-coffee'), name: 'Mine' }, {})).toBe('Mine')
    expect(titleOf(item('t-bizum'), {})).toBe('')
  })
})

describe('proposedCategory', () => {
  it('reads the LLM’s category, caption and reasoning', () => {
    expect(proposedCategory(item('t-coffee'), categories)).toMatchObject({ category: { id: 'c-food_dining' }, confidence: 'high', reasoning: 'A café' })
    expect(proposedCategory(item('t-amazon'), categories)).toBeNull()
    expect(proposedCategory(item('t-bizum'), categories)).toBeNull()
  })

  it('ignores a category that doesn’t exist or doesn’t suit the direction', () => {
    expect(proposedCategory(withGuess(item('t-coffee'), 'c-nope'), categories)).toBeNull()
    expect(proposedCategory(withGuess(item('t-coffee'), 'c-income'), categories)).toBeNull()
  })
})

describe('primaryAction (swipe right, Enter, Confirm)', () => {
  it('accepts a high or medium guess in one gesture', () => {
    expect(primaryAction(item('t-coffee'), {}, categories)).toEqual({ label: 'Confirm', draft: { choice: category('c-food_dining') } })
    expect(isSure(item('t-hosting'), categories)).toBe(true)
  })

  it('shows the tree and needs a selection for a low guess, no guess, or on Change', () => {
    expect(isPicking(item('g-shop'), {}, categories)).toBe(true)
    expect(primaryAction(item('g-shop'), {}, categories)).toEqual({ label: 'Pick a category', draft: null })
    expect(primaryAction(item('t-amazon'), {}, categories).draft).toBeNull()
    expect(primaryAction(item('t-coffee'), { changing: true }, categories).draft).toBeNull()
    expect(primaryAction(item('t-coffee'), { changing: true, choice: category('c-housing') }, categories))
      .toEqual({ label: 'Confirm', draft: { changing: true, choice: category('c-housing') } })
  })

  it('on the expense picker, needs an expense picked', () => {
    expect(isPicking(item('t-bizum'), { choice: { kind: 'payback' } }, categories)).toBe(false)
    expect(primaryAction(item('t-bizum'), { choice: { kind: 'payback' } }, categories)).toEqual({ label: 'Pick an expense', draft: null })
    expect(primaryAction(item('t-bizum'), { choice: { kind: 'payback' }, payback: nap }, categories)).toMatchObject({ label: 'Confirm' })
    expect(backToFront({ choice: { kind: 'payback' }, payback: nap, name: 'x' })).toEqual({ choice: undefined, payback: null, name: 'x' })
  })
})

describe('resolveBody', () => {
  it('sends the title as the name and exactly one of a category and an expense', () => {
    expect(resolveBody(item('t-coffee'), {})).toBeNull()
    expect(resolveBody(item('t-coffee'), { choice: category('c-food_dining') })).toEqual({ name: 'Café Central', categoryId: 'c-food_dining', paybackOf: null })
    expect(resolveBody(item('t-coffee'), { name: '  ', choice: category('c-food_dining') })?.name).toBeNull()
    expect(resolveBody(item('t-bizum'), { choice: { kind: 'payback' } })).toBeNull()
    expect(resolveBody(item('t-bizum'), { name: ' Pizza ', choice: { kind: 'payback' }, payback: nap })).toEqual({ name: 'Pizza', categoryId: null, paybackOf: 't-nap' })
  })
})
