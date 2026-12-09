import BaseModel from 'src/db/domain/base.entity'

/**
 * How a category's money counts in totals. Only roots carry it; every
 * descendant inherits its root's kind.
 */
export type CategoryKind = 'expense' | 'income' | 'excluded'
export const CATEGORY_KINDS: CategoryKind[] = ['expense', 'income', 'excluded']

export interface Category extends BaseModel {
  name: string
  /** Null only for the static roots. */
  parentId: string | null
  /** Set only on the static roots (see root-categories.ts). */
  kind: CategoryKind | null
  /** Stable code handle of a static root, e.g. 'transfers'. Null for user categories. */
  systemKey: string | null
  /** Relation behind `parentId`; not loaded by default, use `parentId`. */
  parent?: Category | null
}
