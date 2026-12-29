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
    // Installed on iOS (status bar `black-translucent`) the page runs under the status bar and
    // the rounded corners: pad by the safe areas, and keep a strip of background behind the clock.
    <div className="flex min-h-dvh pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[env(safe-area-inset-top)] bg-background" />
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
