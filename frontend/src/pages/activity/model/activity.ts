import { routes } from '@shared/config'
import type { ActivityItem } from './activity.schema'

// What the list shows and filters on. Pure, so it's tested without rendering.

/** A group's main transaction: the member with its date and bank text. */
export const anchorOf = (item: ActivityItem) =>
  item.members.find((member) => member.date === item.date && member.description === item.description) ?? item.members[0]

/** The name to show: the item's (a group's own), else its main transaction's; `null` shows the bank text. */
export const displayName = (item: ActivityItem): string | null => item.name ?? (item.kind === 'group' ? anchorOf(item)?.name ?? null : null)

export const isReviewed = (item: ActivityItem) => item.categoryId !== null

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** The search: any name or bank text (a group's members too), case and accents ignored. */
export function searchActivity(items: readonly ActivityItem[], query: string): ActivityItem[] {
  const words = fold(query.trim())
  if (!words) return [...items]
  return items.filter((item) => {
    const texts = [item.name, item.description, ...item.members.flatMap((member) => [member.name, member.description])]
    return texts.some((text) => text && fold(text).includes(words))
  })
}

/** Consecutive items by day, newest first (the API's order). */
export function groupByDay(items: readonly ActivityItem[]): { date: string; items: ActivityItem[] }[] {
  const days: { date: string; items: ActivityItem[] }[] = []
  for (const item of items) {
    const last = days.at(-1)
    if (last?.date === item.date) last.items.push(item)
    else days.push({ date: item.date, items: [item] })
  }
  return days
}

/** Where a row goes: Catch up for an unreviewed one, its details otherwise. */
export const rowLink = (item: ActivityItem) => (isReviewed(item) ? routes.transaction(item.id) : routes.catchUpItem(item.id))
