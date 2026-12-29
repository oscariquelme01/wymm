import type { Category } from '../model/category.schema'

// The categories are a tree: fixed roots, children underneath (one level in practice, any depth here).

export function findCategory(categories: readonly Category[], id: string | null | undefined): Category | undefined {
  return id ? categories.find((category) => category.id === id) : undefined
}

/** The category's top-level ancestor (itself for a root). */
export function rootOf(categories: readonly Category[], category: Category): Category {
  const seen = new Set<string>()
  let current = category
  while (current.parentId && !seen.has(current.id)) {
    seen.add(current.id)
    const parent = findCategory(categories, current.parentId)
    if (!parent) break
    current = parent
  }
  return current
}

/** `Transportation` for Vehicle Expenses; `null` for a root. */
export function parentName(categories: readonly Category[], category: Category): string | null {
  return findCategory(categories, category.parentId)?.name ?? null
}

// What a root is for, where its name alone doesn't say it.
const rootDescriptions: Record<string, string> = {
  transfers: 'Between your accounts',
}

/** The caption next to a category in pickers: its parent's name, or what the root is for. */
export function categoryUnder(categories: readonly Category[], category: Category): string {
  return parentName(categories, category) ?? (category.systemKey ? rootDescriptions[category.systemKey] ?? '' : '')
}

/** Roots in the API's order, each followed by its descendants (depth first). */
export function treeOrder(categories: readonly Category[]): Category[] {
  const ids = new Set(categories.map((category) => category.id))
  const children = new Map<string | null, Category[]>()
  for (const category of categories) {
    // A child whose parent is missing is shown as a root rather than lost.
    const key = category.parentId && ids.has(category.parentId) ? category.parentId : null
    children.set(key, [...(children.get(key) ?? []), category])
  }
  const ordered: Category[] = []
  const visit = (parentId: string | null) => {
    for (const category of children.get(parentId) ?? []) {
      if (ordered.includes(category)) continue
      ordered.push(category)
      visit(category.id)
    }
  }
  visit(null)
  return ordered
}

export type TreeRow = {
  category: Category
  /** 0 for a root. */
  depth: number
  hasChildren: boolean
  expanded: boolean
  selectable: boolean
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/**
 * The rows a tree picker shows. Only categories that are `selectable`, or lead to one, are in the
 * tree. Without a query: roots, and the children of `expanded` rows. With a query: the categories
 * whose name matches (case and accents ignored) and their ancestors, all open.
 */
export function visibleTreeRows(
  categories: readonly Category[],
  { selectable, expanded, query }: { selectable: (category: Category) => boolean; expanded: ReadonlySet<string>; query: string },
): TreeRow[] {
  const ids = new Set(categories.map((category) => category.id))
  const parentOf = (category: Category) => (category.parentId && ids.has(category.parentId) ? category.parentId : null)
  const children = new Map<string | null, Category[]>()
  for (const category of treeOrder(categories)) children.set(parentOf(category), [...(children.get(parentOf(category)) ?? []), category])

  // Leaves first, so a parent knows whether any child stays.
  const kept = new Set<string>()
  for (const category of [...treeOrder(categories)].reverse()) {
    if (selectable(category) || (children.get(category.id) ?? []).some((child) => kept.has(child.id))) kept.add(category.id)
  }
  const keptChildren = (id: string | null) => (children.get(id) ?? []).filter((category) => kept.has(category.id))

  const words = fold(query.trim())
  let shown: Set<string> | null = null
  if (words) {
    shown = new Set()
    for (const category of categories) {
      if (!kept.has(category.id) || !fold(category.name).includes(words)) continue
      for (let current: Category | undefined = category; current && !shown.has(current.id); current = findCategory(categories, parentOf(current))) {
        shown.add(current.id)
      }
    }
  }

  const rows: TreeRow[] = []
  const visit = (parentId: string | null, depth: number) => {
    for (const category of keptChildren(parentId)) {
      if (shown && !shown.has(category.id)) continue
      const hasChildren = keptChildren(category.id).length > 0
      const open = hasChildren && (shown ? keptChildren(category.id).some((child) => shown.has(child.id)) : expanded.has(category.id))
      rows.push({ category, depth, hasChildren, expanded: open, selectable: selectable(category) })
      if (open) visit(category.id, depth + 1)
    }
  }
  visit(null, 0)
  return rows
}
