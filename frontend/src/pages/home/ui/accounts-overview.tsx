import { useState } from 'react'
import { Link } from 'react-router'
import { AccountsManager } from '@widgets/accounts-manager'
import { accountTitle, sortAccounts, totalBalance, useAccountsStore, type Account } from '@entities/account'
import { routes } from '@shared/config'
import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { Dialog, LoadError, Skeleton } from '@shared/ui'
import { CatchUpBanner } from './catch-up-link'

/** The total across accounts, then each account by role. Phone: a list; tablet and desktop: a grid. */
export function AccountsOverview() {
  const request = useAccountsStore((state) => state.accounts)
  const loadAccounts = useAccountsStore((state) => state.loadAccounts)

  if (request.status === 'error' && !request.data) {
    return <LoadError message="Couldn't load your accounts." onRetry={() => void loadAccounts()} className="xl:px-8 xl:py-7" />
  }

  const accounts = request.data ? sortAccounts(request.data) : null

  if (accounts?.length === 0) {
    return (
      <section aria-label="Accounts" className="flex flex-col items-start gap-2 xl:border-b xl:border-border xl:px-8 xl:py-7">
        <p className="text-muted-foreground">No accounts yet.</p>
        <Link to={routes.accounts} className="flex h-11 items-center font-medium">Connect a bank</Link>
      </section>
    )
  }

  const total = accounts ? formatMoney(totalBalance(accounts)) : null

  return (
    <>
      {/* Phone */}
      <section aria-label="Accounts" className="flex flex-col gap-3 md:hidden">
        <Total amount={total} />
        <div className="flex flex-col">
          {accounts
            ? accounts.map((account) => <AccountRow key={account.id} account={account} />)
            : <Skeleton className="my-2 h-10 w-full" />}
          <ManageAccountsLink className="h-11 text-sm" />
        </div>
      </section>

      {/* Tablet: total and banner, then a row of accounts. Desktop: one grid, banner in the header. */}
      <section
        aria-label="Accounts"
        className="hidden md:flex md:flex-col md:gap-6 xl:grid xl:grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] xl:border-b xl:border-border xl:px-8 xl:py-7"
      >
        <div className="grid grid-cols-2 items-end gap-8 xl:contents">
          <div className="flex flex-col">
            <Total amount={total} />
            <ManageAccountsButton className="h-8 text-[13px]" />
          </div>
          <CatchUpBanner className="xl:hidden" />
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-border pt-5 xl:contents">
          {accounts
            ? accounts.map((account) => <AccountCell key={account.id} account={account} />)
            : <Skeleton className="h-14 w-40" />}
        </div>
      </section>
    </>
  )
}

function Total({ amount }: { amount: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-sm text-muted-foreground">All accounts</span>
      <span className="text-[44px] leading-[50px] font-semibold tracking-[-0.025em] xl:text-[32px] xl:leading-[38px]">
        {amount ?? <Skeleton className="h-10 w-56" />}
      </span>
    </div>
  )
}

const manageClass = 'flex items-center self-start font-medium text-muted-foreground hover:text-foreground'

/** Phones: the Accounts page. */
function ManageAccountsLink({ className }: { className: string }) {
  return <Link to={routes.accounts} className={cn(manageClass, className)}>Manage accounts</Link>
}

/** Tablet and desktop: the accounts manager in a dialog over Home. */
function ManageAccountsButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(manageClass, className)}>Manage accounts</button>
      <Dialog title="Accounts" open={open} onOpenChange={setOpen}>
        <AccountsManager />
      </Dialog>
    </>
  )
}

const availableText = (account: Account) => (account.available === null ? null : `${formatMoney(account.available)} available`)

function AccountRow({ account }: { account: Account }) {
  const subtitle = [account.role ? account.institution : 'No role yet', availableText(account)].filter(Boolean).join(', ')
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-divider">
      <span className="flex flex-col gap-px">
        <span className="font-medium">{accountTitle(account)}</span>
        <span className="text-[13px] leading-[18px] text-muted-foreground">{subtitle}</span>
      </span>
      <span className="text-[17px] font-medium">{formatMoney(account.balance)}</span>
    </div>
  )
}

function AccountCell({ account }: { account: Account }) {
  const available = availableText(account)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-sm">
        {accountTitle(account)} <span className="text-muted-foreground">{account.role ? account.institution : 'No role yet'}</span>
      </span>
      <span className="text-2xl leading-[30px] font-semibold tracking-[-0.025em]">{formatMoney(account.balance)}</span>
      {available && <span className="text-[13px] leading-[18px] text-muted-foreground">{available}</span>}
    </div>
  )
}
