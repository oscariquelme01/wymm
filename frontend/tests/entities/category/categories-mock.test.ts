import { describe, expect, it } from 'vitest'
import { createCategoryMock, deleteCategoryMock, listCategoriesMock, renameCategoryMock } from '@entities/category/api/categories.mock'

describe('categories mock', () => {
  it('adds, renames and deletes the user’s categories, but not the fixed ones', async () => {
    const coffee = await createCategoryMock(' Coffee ', 'cat-food_dining')
    expect(coffee).toMatchObject({ name: 'Coffee', parentId: 'cat-food_dining', kind: 'expense', isSystem: false })
    await expect(createCategoryMock('  ', 'cat-food_dining')).rejects.toMatchObject({ status: 400 })
    await expect(createCategoryMock('X', 'cat-nope')).rejects.toMatchObject({ status: 404 })

    expect(await renameCategoryMock(coffee.id, 'Cafés')).toMatchObject({ name: 'Cafés' })
    await expect(renameCategoryMock('cat-housing', 'Home')).rejects.toMatchObject({ status: 403 })

    await deleteCategoryMock(coffee.id)
    await expect(deleteCategoryMock('cat-income')).rejects.toMatchObject({ status: 403 })
    expect((await listCategoriesMock()).some((category) => category.id === coffee.id)).toBe(false)
  })
})
