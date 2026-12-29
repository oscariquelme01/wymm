import type { MouseEvent } from 'react'
import { Link } from 'react-router'
import { accountRoleLabels } from '@entities/account'
import { findCategory, type Category } from '@entities/category'
import { cn } from '@shared/lib/cn'
import { formatDay } from '@shared/lib/format-date'
import { formatMoney } from '@shared/lib/format-money'
import { displayName, groupByDay, isReviewed, rowLink } from '../model/activity'
import type { ActivityItem } from '../model/activity.schema'

type RowsProps = {
  items: readonly ActivityItem[]
  categories: readonly Category[]
  selectedId: string | null
  /** A reviewed row on desktop: open it in the drawer instead of following the link. */
  onOpen: (item: ActivityItem, event: MouseEvent) => void
}

const amountClass = (amount: number) => (amount > 0 ? 'text-positive' : 'text-foreground')

function Title({ item, className }: { item: ActivityItem; className?: string }) {
  const name = displayName(item)
  return (
    <span className={cn('flex min-w-0 items-baseline gap-2', className)}>
      {isReviewed(item) && name
        ? <span className="truncate font-medium">{name}</span>
        : <span className="truncate font-mono text-xs font-normal">{item.description}</span>}
      {item.kind === 'group' && <span className="flex-none text-[13px] font-normal text-muted-foreground">{item.members.length} grouped</span>}
    </span>
  )
}

/** Phone: rows grouped by day, each a link. */
export function ActivityList({ items, categories }: Omit<RowsProps, 'selectedId' | 'onOpen'>) {
  return (
    <div className="flex flex-col md:hidden">
      {groupByDay(items).map((day) => (
        <section key={day.date} aria-label={formatDay(day.date)} className="flex flex-col">
          <h2 className="m-0 pt-3.5 pb-1 text-[13px] leading-[18px] font-medium text-muted-foreground">{formatDay(day.date)}</h2>
          {day.items.map((item) => (
            <Link key={item.id} to={rowLink(item)} className="flex min-h-14 items-center justify-between gap-3 border-b border-divider">
              <span className="flex min-w-0 flex-col gap-px">
                <Title item={item} />
                <span className="text-[13px] leading-[18px] text-muted-foreground">
                  {isReviewed(item)
                    ? [findCategory(categories, item.categoryId)?.name, item.account.role ? accountRoleLabels[item.account.role] : item.account.institution].filter(Boolean).join(', ')
                    : <span className="text-accent">Add category</span>}
                </span>
              </span>
              <span className={cn('flex-none whitespace-nowrap', amountClass(item.amount))}>{formatMoney(item.amount, { signed: true })}</span>
            </Link>
          ))}
        </section>
      ))}
    </div>
  )
}

/** Tablet and desktop: a table. A row opens its details (desktop: in the drawer) or Catch up. */
export function ActivityTable({ items, categories, selectedId, onOpen }: RowsProps) {
  const head = 'border-b border-border py-[9px] text-left text-[13px] font-normal text-muted-foreground'
  const cell = 'border-b border-row-border py-[13px] xl:py-2.5'
  return (
    <div className="-mx-4 hidden overflow-x-auto md:block xl:mx-0">
      <table className="w-full table-fixed border-separate border-spacing-0 text-sm leading-5 xl:min-w-[860px]">
        <colgroup>
          <col className="w-[10%] xl:w-[88px]" />
          <col className="w-[30%] xl:w-auto" />
          <col className="w-[24%] xl:w-[208px]" />
          <col className="w-[20%] xl:w-[164px]" />
          <col className="w-[16%] xl:w-[124px]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={cn(head, 'pr-2 pl-4 xl:pl-5')}>Date</th>
            <th scope="col" className={cn(head, 'px-2')}>Name</th>
            <th scope="col" className={cn(head, 'px-2')}>Category</th>
            <th scope="col" className={cn(head, 'px-2')}>Account</th>
            <th scope="col" className={cn(head, 'pr-4 pl-2 text-right xl:pr-5')}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const category = findCategory(categories, item.categoryId)
            return (
              <tr
                key={item.id}
                onClick={(event) => {
                  // The name is the row's link; a click anywhere else in the row does the same.
                  if ((event.target as Element).closest('a')) return
                  event.currentTarget.querySelector('a')?.click()
                }}
                className={cn('cursor-pointer hover:bg-divider/40', item.id === selectedId && 'bg-row-selected hover:bg-row-selected')}
              >
                <td className={cn(cell, 'pr-2 pl-4 whitespace-nowrap text-muted-foreground xl:pl-5')}>{formatDay(item.date)}</td>
                <th scope="row" className={cn(cell, 'px-2 text-left font-normal')}>
                  <Link
                    to={rowLink(item)}
                    aria-current={item.id === selectedId || undefined}
                    onClick={(event) => onOpen(item, event)}
                    className="flex min-w-0 items-center"
                  >
                    <Title item={item} />
                  </Link>
                </th>
                <td className={cn(cell, 'truncate px-2')}>
                  {category ? category.name : <span className="font-medium text-accent">Add category</span>}
                </td>
                <td className={cn(cell, 'truncate px-2')}>
                  {item.account.role ? accountRoleLabels[item.account.role] : null}{' '}
                  <span className="text-muted-foreground">{item.account.institution}</span>
                </td>
                <td className={cn(cell, 'pr-4 pl-2 text-right whitespace-nowrap xl:pr-5', amountClass(item.amount))}>
                  {formatMoney(item.amount, { signed: true })}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
