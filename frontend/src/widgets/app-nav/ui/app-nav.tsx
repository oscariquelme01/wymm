import { NavLink, useLocation } from 'react-router'
import { routes } from '@shared/config'
import { cn } from '@shared/lib/cn'
import { navItems, type NavItem } from '../model/nav-items'

type AppNavProps = {
  /** Items waiting in catch up; hidden when 0 or unknown. */
  catchUpCount?: number
}

function CatchUpCount({ item, count }: { item: NavItem; count?: number }) {
  if (!item.showsCatchUpCount || !count) return null
  return <span className="text-accent">{count}</span>
}

// `end` on Home only: every path starts with `/`.
const isEnd = (item: NavItem) => item.to === routes.home

/** Is the item's section on screen: its own path, or one it also covers. */
function useCurrent() {
  const { pathname } = useLocation()
  return (item: NavItem, isActive: boolean) => isActive || !!item.alsoCurrentOn?.some((path) => pathname.startsWith(path))
}

/** Phone: tab bar at the bottom. */
export function BottomTabs({ catchUpCount }: AppNavProps) {
  const current = useCurrent()
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-divider bg-background px-2 pt-1.5 pb-[max(22px,env(safe-area-inset-bottom))] text-[11px] leading-[14px] font-medium md:hidden"
    >
      {navItems.filter((item) => !item.desktopOnly).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={isEnd(item)}
          className={({ isActive }) => cn(
            'flex h-[50px] flex-col items-center justify-center gap-1',
            current(item, isActive) ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          <item.icon width={20} height={20} />
          <span>{item.label} <CatchUpCount item={item} count={catchUpCount} /></span>
        </NavLink>
      ))}
    </nav>
  )
}

/** Tablet: a rail on the left. */
export function NavRail({ catchUpCount }: AppNavProps) {
  const current = useCurrent()
  return (
    <nav
      aria-label="Main"
      className="sticky top-[env(safe-area-inset-top)] hidden h-[calc(100dvh-env(safe-area-inset-top))] w-[84px] flex-none flex-col gap-2 border-r border-divider px-1.5 py-6 text-[11px] leading-[14px] font-medium md:flex xl:hidden"
    >
      {navItems.filter((item) => !item.desktopOnly).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={isEnd(item)}
          className={({ isActive }) => cn(
            'flex h-[60px] flex-col items-center justify-center gap-[5px] rounded-lg',
            current(item, isActive) ? 'bg-rail-active text-foreground' : 'text-muted-foreground',
          )}
        >
          <item.icon width={20} height={20} />
          <span>{item.label} <CatchUpCount item={item} count={catchUpCount} /></span>
        </NavLink>
      ))}
    </nav>
  )
}

/** Desktop: a sidebar with the name and every section. */
export function Sidebar({ catchUpCount }: AppNavProps) {
  const current = useCurrent()
  return (
    <aside className="sticky top-[env(safe-area-inset-top)] hidden h-[calc(100dvh-env(safe-area-inset-top))] w-56 flex-none flex-col gap-6 px-3 py-[18px] text-sm xl:flex">
      <div className="px-2.5 text-base font-semibold tracking-[-0.02em]">
        Where is my <span className="text-positive">Money</span>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-0.5">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={isEnd(item)}
            className={({ isActive }) => cn(
              'flex h-[34px] items-center gap-2.5 rounded-sm px-2.5',
              current(item, isActive) ? 'bg-divider text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <item.icon width={17} height={17} className="flex-none" />
            <span className="flex-1">{item.label}</span>
            <CatchUpCount item={item} count={catchUpCount} />
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
