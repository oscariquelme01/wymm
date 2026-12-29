import { useEffect } from 'react'
import { useAccountsStore } from '@entities/account'
import { useCatchUpCountStore } from '@entities/catch-up'
import { useCategoriesStore } from '@entities/category'
import { useHomeStore } from '../model/home.store'
import { AccountsOverview } from './accounts-overview'
import { CashFlow } from './cash-flow-chart'
import { CatchUpBanner } from './catch-up-link'
import { HomeHeader } from './home-header'
import { ModeControl } from './period-controls'
import { PeriodTotals } from './period-totals'
import { SpendingByCategory } from './spending-donut'

export function HomePage() {
  const period = useHomeStore((state) => state.period)
  const load = useHomeStore((state) => state.load)
  const loadAccounts = useAccountsStore((state) => state.loadAccounts)
  const loadCatchUpCount = useCatchUpCountStore((state) => state.loadCount)
  const loadCategories = useCategoriesStore((state) => state.loadCategories)

  useEffect(() => {
    // Fresh each visit: Catch up and Treasury move the Treasury account's "available".
    void loadAccounts({ force: true })
    void loadCatchUpCount()
    void loadCategories()
  }, [loadAccounts, loadCatchUpCount, loadCategories])

  useEffect(() => {
    void load()
  }, [period, load])

  return (
    <main className="flex flex-col gap-8 px-5 pb-7 md:gap-7 md:px-8 md:pt-7 md:pb-8 xl:min-h-full xl:gap-0 xl:p-0">
      <HomeHeader />
      <AccountsOverview />
      <CatchUpBanner className="md:hidden" />

      <div className="flex flex-col gap-8 md:gap-7 xl:flex-1 xl:flex-row xl:flex-wrap xl:gap-0">
        <div className="flex flex-col gap-8 md:gap-7 xl:min-w-0 xl:flex-[3_1_560px] xl:gap-10 xl:px-8 xl:pt-7 xl:pb-8">
          <div className="flex flex-col gap-5 md:border-t md:border-border md:pt-6 xl:border-0 xl:pt-0">
            <ModeControl size="lg" className="md:hidden" />
            <PeriodTotals />
          </div>
          <CashFlow />
        </div>
        <div className="md:border-t md:border-border md:pt-6 xl:flex-[1_1_300px] xl:border-t-0 xl:border-l xl:px-7 xl:pt-7 xl:pb-8">
          <SpendingByCategory />
        </div>
      </div>
    </main>
  )
}
