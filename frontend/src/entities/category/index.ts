export { categoryListSchema, categorySchema, type Category, type CategoryKind } from './model/category.schema'
export { useCategoriesStore } from './model/categories.store'
export { categoryUnder, findCategory, parentName, rootOf, treeOrder, visibleTreeRows, type TreeRow } from './lib/category-tree'
export { CategoryTreePicker } from './ui/category-tree-picker'
export { createCategory, deleteCategory, renameCategory } from './api/categories'
// Mock data for other slices' mocks (`npm run dev:mock` only; production never reaches it).
export { categoriesMock } from './api/categories.mock'
