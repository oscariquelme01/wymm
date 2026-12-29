import { Fragment, useEffect, useState } from 'react'
import { createCategory, deleteCategory, findCategory, renameCategory, useCategoriesStore, type Category } from '@entities/category'
import { errorMessage } from '@shared/api'
import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { LoadError, Skeleton } from '@shared/ui'
import { categoryRows, thisMonth, type CategoryRow } from '../model/rows'
import { useMonthSummary } from '../model/use-month-summary'

type Editing = { kind: 'add'; parentId: string } | { kind: 'edit'; id: string } | null

// One row layout: a 3-column table on desktop; name and action (with the amount under the
// name) below that.
const rowGrid = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-row-border xl:grid-cols-[minmax(0,1fr)_140px_130px] xl:gap-x-0'
const cellX = 'xl:px-5'
const smallButton = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-sm border border-border-control bg-surface px-3 text-[13px] leading-5 font-medium whitespace-nowrap disabled:opacity-40 xl:h-7'

/**
 * The categories: the fixed roots with this month's money, and the user's
 * own underneath them. Add a child to a root; rename or delete your own.
 */
export function CategoriesPage() {
  const request = useCategoriesStore((state) => state.categories)
  const loadCategories = useCategoriesStore((state) => state.loadCategories)
  const { summary, reload } = useMonthSummary()
  const [editing, setEditing] = useState<Editing>(null)
  const month = thisMonth()

  useEffect(() => {
    void loadCategories()
  }, [loadCategories])

  const categories = request.data
  const rows = categories ? categoryRows(categories, summary.data) : null

  /** After any change: everyone sees the new categories; money may have moved between them. */
  const changed = async () => {
    await loadCategories({ force: true })
    reload()
    setEditing(null)
  }

  return (
    <main className="flex flex-col pb-8 xl:min-h-full">
      <header className="flex flex-col gap-1 px-5 pt-[22px] pb-4 md:px-8 md:pt-7 xl:min-h-[52px] xl:flex-row xl:flex-wrap xl:items-center xl:justify-between xl:gap-3 xl:border-b xl:border-border xl:px-5 xl:py-2">
        <h1 className="m-0 text-[17px] leading-[22px] font-semibold md:text-[22px] md:leading-7 xl:text-[15px] xl:leading-5">Categories</h1>
        <span className="text-[13px] text-muted-foreground">
          The {categories ? categories.filter((category) => category.parentId === null).length : 'main'}{categories ? ' main' : ''} categories are fixed. Add your own underneath them.
        </span>
      </header>

      {request.status === 'error' && !categories && (
        <LoadError message="Couldn’t load your categories." onRetry={() => void loadCategories()} className="px-5 md:px-8 xl:px-5" />
      )}
      {summary.status === 'error' && <LoadError message={`Couldn’t load ${month.name}’s amounts.`} onRetry={reload} className="px-5 md:px-8 xl:px-5" />}
      {!rows && request.status !== 'error' && <Skeleton className="mx-5 my-4 h-40 md:mx-8 xl:mx-5" />}

      {rows && categories && (
        <div role="table" aria-label="Categories" className="px-5 text-sm leading-5 md:px-8 xl:mx-auto xl:mt-4 xl:w-full xl:max-w-[760px] xl:px-0">
          <div role="row" className={cn(rowGrid, 'hidden border-border text-[13px] text-muted-foreground xl:grid')}>
            <span role="columnheader" className={cn(cellX, 'py-2.5')}>Name</span>
            <span role="columnheader" className={cn(cellX, 'py-2.5 text-right')}>{month.name}</span>
            <span role="columnheader" className={cn(cellX, 'py-2.5')}><span className="sr-only">Actions</span></span>
          </div>
          {rows.map((row) => (
            <Fragment key={row.category.id}>
              {editing?.kind === 'edit' && editing.id === row.category.id
                ? (
                  <EditRow
                    category={row.category}
                    parentName={findCategory(categories, row.category.parentId)?.name ?? 'its parent'}
                    onDone={changed}
                    onCancel={() => setEditing(null)}
                  />
                )
                : (
                  <Row
                    row={row}
                    onAction={() => setEditing(row.action === 'add-child' ? { kind: 'add', parentId: row.category.id } : { kind: 'edit', id: row.category.id })}
                  />
                )}
              {editing?.kind === 'add' && editing.parentId === row.category.id && (
                <AddRow parent={row.category} onDone={changed} onCancel={() => setEditing(null)} />
              )}
            </Fragment>
          ))}
        </div>
      )}
    </main>
  )
}

function Row({ row, onAction }: { row: CategoryRow; onAction: () => void }) {
  const amount = row.amount === null ? '' : formatMoney(row.amount)
  const child = row.depth > 0
  return (
    <div role="row" className={cn(rowGrid, 'min-h-14 xl:min-h-[38px]')}>
      <span role="rowheader" className={cn(cellX, 'flex min-w-0 flex-col py-2', child && 'pl-[26px] xl:pl-[46px]')}>
        <span className={cn('truncate', child ? 'font-normal' : 'font-medium')}>{row.category.name}</span>
        {amount && <span className="text-[13px] leading-[18px] text-muted-foreground xl:hidden">{amount}</span>}
      </span>
      <span role="cell" className={cn(cellX, 'hidden text-right xl:block')}>{amount}</span>
      <span role="cell" className={cn(cellX, 'text-right')}>
        <button
          type="button"
          onClick={onAction}
          aria-label={row.action === 'add-child' ? `Add a category under ${row.category.name}` : `Edit ${row.category.name}`}
          className={smallButton}
        >
          {row.action === 'add-child' ? <><span aria-hidden="true">+</span>Add child</> : 'Edit'}
        </button>
      </span>
    </div>
  )
}

type NameFormProps = {
  label: string
  initial: string
  onSave: (name: string) => Promise<void>
  onCancel: () => void
  /** Edit: a Delete button next to Save. */
  onDelete?: () => void
}

/** An inline name field: Enter or Save saves, Esc or Cancel leaves it. The API's message on failure. */
function NameForm({ label, initial, onSave, onCancel, onDelete }: NameFormProps) {
  const [name, setName] = useState(initial)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setPending(true)
    setError(null)
    try {
      await onSave(name)
    } catch (failure) {
      console.error(failure)
      setError(errorMessage(failure))
      setPending(false)
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      className="flex flex-col gap-2 py-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          aria-label={label}
          placeholder="Name"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel()
          }}
          className="h-9 min-w-0 flex-1 basis-48 rounded-md border border-border-input bg-background px-3 text-base outline-none focus:border-foreground xl:h-8 xl:max-w-80 xl:text-sm"
        />
        <button type="submit" disabled={pending} className={cn(smallButton, 'border-transparent bg-accent text-accent-foreground')}>Save</button>
        <button type="button" onClick={onCancel} className={smallButton}>Cancel</button>
        {onDelete && <button type="button" onClick={onDelete} className={cn(smallButton, 'text-critical xl:ml-auto')}>Delete</button>}
      </div>
      {error && <p role="alert" className="m-0 text-[13px] text-critical">{error}</p>}
    </form>
  )
}

function AddRow({ parent, onDone, onCancel }: { parent: Category; onDone: () => Promise<void>; onCancel: () => void }) {
  return (
    <div role="row" className="border-b border-row-border pl-[26px] xl:pr-5 xl:pl-[46px]">
      <div role="cell">
        <NameForm
          label={`New category under ${parent.name}`}
          initial=""
          onSave={async (name) => {
            await createCategory(name, parent.id)
            await onDone()
          }}
          onCancel={onCancel}
        />
      </div>
    </div>
  )
}

function EditRow({ category, parentName, onDone, onCancel }: { category: Category; parentName: string; onDone: () => Promise<void>; onCancel: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async () => {
    setPending(true)
    setError(null)
    try {
      await deleteCategory(category.id)
      await onDone()
    } catch (failure) {
      console.error(failure)
      setError(errorMessage(failure))
      setPending(false)
    }
  }

  return (
    <div role="row" className="border-b border-row-border pl-[26px] xl:pr-5 xl:pl-[46px]">
      <div role="cell">
        {confirming
          ? (
            <div role="group" aria-label={`Delete ${category.name}`} className="flex flex-col gap-2 py-2">
              <p className="m-0">Delete {category.name}? Its transactions move to {parentName}.</p>
              <div className="flex gap-2">
                <button type="button" disabled={pending} onClick={() => void remove()} className={cn(smallButton, 'border-transparent bg-critical text-accent-foreground')}>Delete</button>
                <button type="button" onClick={() => setConfirming(false)} className={smallButton}>Keep</button>
              </div>
              {error && <p role="alert" className="m-0 text-[13px] text-critical">{error}</p>}
            </div>
          )
          : (
            <NameForm
              label={`Rename ${category.name}`}
              initial={category.name}
              onSave={async (name) => {
                await renameCategory(category.id, name)
                await onDone()
              }}
              onCancel={onCancel}
              onDelete={() => setConfirming(true)}
            />
          )}
      </div>
    </div>
  )
}
