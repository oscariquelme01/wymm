import { Link } from 'react-router'
import { AccountsManager } from '@widgets/accounts-manager'
import { routes } from '@shared/config'
import { BackIcon } from '@shared/ui'

/** `/accounts`: the accounts manager as a page (phones; tablet and desktop open it over Home). */
export function AccountsPage() {
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-col">
      <header className="flex items-center pt-3 pr-5 pb-1 pl-2 md:pt-6">
        <Link to={routes.home} aria-label="Back to Home" className="flex size-11 items-center justify-center">
          <BackIcon />
        </Link>
        <h1 className="m-0 text-[17px] leading-[22px] font-semibold">Accounts</h1>
      </header>
      <div className="px-5 pt-2 pb-8">
        <AccountsManager />
      </div>
    </main>
  )
}
