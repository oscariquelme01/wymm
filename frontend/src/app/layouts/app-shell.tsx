import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { useCatchUpCountStore } from '@entities/catch-up'
import { BottomTabs, NavRail, Sidebar } from '@widgets/app-nav'

/** The nav for the screen size around the current page. */
export function AppShell() {
  const catchUpCount = useCatchUpCountStore((state) => state.count.data ?? undefined)
  const loadCount = useCatchUpCountStore((state) => state.loadCount)

  useEffect(() => {
    void loadCount()
  }, [loadCount])

  return (
    <div className="flex min-h-dvh">
      <Sidebar catchUpCount={catchUpCount} />
      <NavRail catchUpCount={catchUpCount} />
      {/* Room for the phone's tab bar below the content; a rounded panel on desktop. */}
      <div className="min-w-0 flex-1 pb-[100px] md:pb-0 xl:m-2 xl:min-h-[calc(100dvh-16px)] xl:rounded-xl xl:border xl:border-border xl:bg-panel">
        <Outlet />
      </div>
      <BottomTabs catchUpCount={catchUpCount} />
    </div>
  )
}
