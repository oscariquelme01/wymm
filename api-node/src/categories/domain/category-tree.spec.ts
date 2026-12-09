import { CategoryTree } from './category-tree'

describe('CategoryTree', () => {
  // food (root, expense) > restaurants > pizza ; income (root) > salary
  const tree = new CategoryTree([
    { id: 'food', parentId: null, kind: 'expense' },
    { id: 'restaurants', parentId: 'food', kind: null },
    { id: 'pizza', parentId: 'restaurants', kind: null },
    { id: 'income', parentId: null, kind: 'income' },
    { id: 'salary', parentId: 'income', kind: null },
    { id: 'orphan', parentId: 'gone', kind: null },
  ])

  it('children inherit their root kind at any depth', () => {
    expect(tree.kindOf('food')).toBe('expense')
    expect(tree.kindOf('pizza')).toBe('expense')
    expect(tree.kindOf('salary')).toBe('income')
    expect(tree.rootOf('pizza')?.id).toBe('food')
  })

  it('unknown or orphaned categories have no kind', () => {
    expect(tree.kindOf('nope')).toBeNull()
    expect(tree.kindOf('orphan')).toBeNull()
  })

  it('descendants include the category itself and all depths', () => {
    expect(tree.descendantsOf('food').sort()).toEqual([
      'food',
      'pizza',
      'restaurants',
    ])
    expect(tree.descendantsOf('pizza')).toEqual(['pizza'])
  })

  it('detects moves that would create a cycle', () => {
    expect(tree.wouldCreateCycle('restaurants', 'pizza')).toBe(true)
    expect(tree.wouldCreateCycle('restaurants', 'restaurants')).toBe(true)
    expect(tree.wouldCreateCycle('pizza', 'food')).toBe(false)
    expect(tree.wouldCreateCycle('pizza', 'income')).toBe(false)
  })

  it('survives a corrupt cycle without looping', () => {
    const broken = new CategoryTree([
      { id: 'a', parentId: 'b', kind: null },
      { id: 'b', parentId: 'a', kind: null },
    ])
    expect(broken.kindOf('a')).toBeNull()
    expect(broken.descendantsOf('a').sort()).toEqual(['a', 'b'])
  })
})
