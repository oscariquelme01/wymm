import { CategoryKind } from './category.entity'

/** The fields the tree helpers need; works for entities and plain rows. */
export type CategoryNode = {
  id?: string
  parentId: string | null
  kind: CategoryKind | null
}

/**
 * Read-only view over the whole category list (it's small: load it all).
 * Pure, so analytics and the categories service share the same rules.
 */
export class CategoryTree {
  private readonly byId = new Map<string, CategoryNode>()
  private readonly children = new Map<string, string[]>()

  constructor(categories: CategoryNode[]) {
    for (const category of categories) {
      if (!category.id) continue
      this.byId.set(category.id, category)
      if (category.parentId) {
        const siblings = this.children.get(category.parentId) ?? []
        siblings.push(category.id)
        this.children.set(category.parentId, siblings)
      }
    }
  }

  has(id: string): boolean {
    return this.byId.has(id)
  }

  /** The static root above `id` (itself if it's a root); null if unknown or orphaned. */
  rootOf(id: string): CategoryNode | null {
    const seen = new Set<string>()
    let current = this.byId.get(id)
    while (current?.parentId) {
      if (seen.has(current.parentId)) return null // corrupt cycle: no root
      seen.add(current.parentId)
      current = this.byId.get(current.parentId)
    }
    return current && current.parentId === null ? current : null
  }

  /** Inherited from the root; null if the category isn't attached to a root. */
  kindOf(id: string): CategoryKind | null {
    return this.rootOf(id)?.kind ?? null
  }

  /** `id` and everything below it. */
  descendantsOf(id: string): string[] {
    const result: string[] = []
    const stack = [id]
    while (stack.length) {
      const current = stack.pop()!
      if (result.includes(current)) continue
      result.push(current)
      stack.push(...(this.children.get(current) ?? []))
    }
    return result
  }

  /** Moving `id` under `newParentId` would make it its own ancestor. */
  wouldCreateCycle(id: string, newParentId: string): boolean {
    return this.descendantsOf(id).includes(newParentId)
  }
}
