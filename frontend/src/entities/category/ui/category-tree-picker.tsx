import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@shared/lib/cn'
import { CheckIcon, ChevronRightIcon, SearchIcon } from '@shared/ui'
import { rootOf, visibleTreeRows, type TreeRow } from '../lib/category-tree'
import type { Category } from '../model/category.schema'

type CategoryTreePickerProps = {
  categories: readonly Category[]
  /** Which categories can be picked; others only show as the way to their children. All by default. */
  selectable?: (category: Category) => boolean
  /** The selected category's id. */
  value: string | null
  /** A suggestion to point out ("Suggested"); its root starts open. */
  highlightedId?: string | null
  onChange: (id: string) => void
  label?: string
  className?: string
}

const everything = () => true

/**
 * Picks one category from the tree: a search field, then roots that open to show their children.
 * Selecting only selects. Keys in the tree: ↑ ↓ move, → ← open and close (or go to the child or
 * parent), Enter or Space select; ↓ from the search goes into the tree.
 */
export function CategoryTreePicker({ categories, selectable = everything, value, highlightedId = null, onChange, label = 'Category', className }: CategoryTreePickerProps) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => {
    const open = new Set<string>()
    for (const start of [highlightedId, value]) {
      const category = categories.find((entry) => entry.id === start)
      if (category) open.add(rootOf(categories, category).id)
    }
    return open
  })
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())

  const rows = visibleTreeRows(categories, { selectable, expanded, query })
  // The row that takes Tab: the focused one, else the selected one, else the first.
  const tabId = rows.find((row) => row.category.id === focusedId)?.category.id
    ?? rows.find((row) => row.category.id === value)?.category.id
    ?? rows[0]?.category.id

  const toggle = (categoryId: string, open?: boolean) => setExpanded((current) => {
    const next = new Set(current)
    if (open ?? !next.has(categoryId)) next.add(categoryId)
    else next.delete(categoryId)
    return next
  })

  const focusRow = (row: TreeRow | undefined) => {
    if (!row) return
    setFocusedId(row.category.id)
    rowRefs.current.get(row.category.id)?.focus()
  }

  const activate = (row: TreeRow) => {
    if (row.selectable) onChange(row.category.id)
    else if (row.hasChildren && !query.trim()) toggle(row.category.id)
  }

  const onTreeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = rows.findIndex((row) => row.category.id === focusedId)
    const row = rows[index]
    if (!row) return
    const handled = () => {
      event.preventDefault()
      event.stopPropagation()
    }
    switch (event.key) {
      case 'ArrowDown':
        handled()
        focusRow(rows[index + 1])
        break
      case 'ArrowUp':
        handled()
        focusRow(rows[index - 1])
        break
      case 'ArrowRight':
        handled()
        if (row.hasChildren && !row.expanded) toggle(row.category.id, true)
        else if (row.expanded) focusRow(rows[index + 1])
        break
      case 'ArrowLeft':
        handled()
        if (row.expanded && !query.trim()) toggle(row.category.id, false)
        else focusRow(rows.slice(0, index).reverse().find((candidate) => candidate.depth < row.depth))
        break
      case 'Enter':
      case ' ':
        handled()
        activate(row)
        break
    }
  }

  return (
    <div className={cn('flex flex-col overflow-hidden rounded-md border border-border-input bg-background', className)}>
      <label className="flex h-11 items-center gap-2.5 border-b border-border-control px-3">
        <SearchIcon width={18} height={18} className="flex-none text-muted-foreground" />
        <input
          type="search"
          aria-label={`Search ${label.toLowerCase()}`}
          aria-controls={`${id}-tree`}
          placeholder="Search categories"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' || !rows[0]) return
            event.preventDefault()
            focusRow(rows[0])
          }}
          className="h-[42px] min-w-0 flex-1 border-0 bg-transparent text-base leading-5 font-medium outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div
        id={`${id}-tree`}
        role="tree"
        aria-label={label}
        onKeyDown={onTreeKeyDown}
        className="max-h-[320px] overflow-y-auto overscroll-contain xl:max-h-[400px] [scrollbar-color:var(--color-border-input)_transparent] [scrollbar-width:thin]"
      >
        {rows.map((row) => {
          const { category } = row
          const selected = category.id === value
          return (
            <div
              key={category.id}
              ref={(element) => {
                if (element) rowRefs.current.set(category.id, element)
                else rowRefs.current.delete(category.id)
              }}
              role="treeitem"
              aria-level={row.depth + 1}
              aria-expanded={row.hasChildren ? row.expanded : undefined}
              aria-selected={row.selectable ? selected : undefined}
              aria-disabled={row.selectable ? undefined : true}
              tabIndex={category.id === tabId ? 0 : -1}
              onFocus={() => setFocusedId(category.id)}
              onClick={() => activate(row)}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-2 border-b border-divider pr-3 last:border-b-0 hover:bg-divider/60',
                selected && 'bg-positive/5 shadow-[inset_0_0_0_1px_var(--color-positive)]',
              )}
              style={{ paddingLeft: 4 + row.depth * 24 }}
            >
              {row.hasChildren
                ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={(event) => {
                      event.stopPropagation()
                      if (!query.trim()) toggle(category.id)
                    }}
                    className="flex size-9 flex-none items-center justify-center text-muted-foreground"
                  >
                    <ChevronRightIcon width={16} height={16} className={cn('motion-safe:transition-transform', row.expanded && 'rotate-90')} />
                  </button>
                )
                : <span aria-hidden="true" className="w-9 flex-none" />}
              <span className={cn('flex-1 truncate', row.depth === 0 && 'font-medium', !row.selectable && 'text-muted-foreground')}>{category.name}</span>
              {category.id === highlightedId && (
                <span className="flex-none rounded-full border border-border-control px-2 text-xs leading-5 text-muted-foreground">Suggested</span>
              )}
              {selected && <CheckIcon width={18} height={18} className="flex-none text-positive" />}
            </div>
          )
        })}
        {rows.length === 0 && <p className="m-0 p-3 text-sm text-muted-foreground">No category matches that.</p>}
      </div>
    </div>
  )
}
