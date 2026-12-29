import { routes } from '@shared/config'
import { ActivityIcon, CatchUpIcon, CategoriesIcon, HomeIcon, TreasuryIcon, type NavIcon } from '../ui/nav-icons'

export type NavItem = {
  label: string
  to: string
  icon: NavIcon
  /** Shows the number waiting for review next to the label. */
  showsCatchUpCount?: boolean
  /** Only the desktop sidebar has room for it; phone and tablet reach it from other screens. */
  desktopOnly?: boolean
  /** Other paths that belong to this section: Accounts is reached from Home. */
  alsoCurrentOn?: readonly string[]
}

export const navItems: readonly NavItem[] = [
  { label: 'Home', to: routes.home, icon: HomeIcon, alsoCurrentOn: [routes.accounts] },
  { label: 'Catch up', to: routes.catchUp, icon: CatchUpIcon, showsCatchUpCount: true },
  { label: 'Activity', to: routes.activity, icon: ActivityIcon },
  { label: 'Treasury', to: routes.treasury, icon: TreasuryIcon },
  { label: 'Categories', to: routes.categories, icon: CategoriesIcon, desktopOnly: true },
]
