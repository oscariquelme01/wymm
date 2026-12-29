import { useEffect, useState } from 'react'
import { accountRoleLabels, connectAccount, formatIban, useAccountsStore, type Account, type AccountRole, type Bank } from '@entities/account'
import { errorMessage, type RequestState } from '@shared/api'
import { cn } from '@shared/lib/cn'
import { formatMoney } from '@shared/lib/format-money'
import { redirectTo } from '@shared/lib/redirect'
import { BackIcon, ChevronDownIcon, ChevronRightIcon, CopyIcon, LoadError, Menu, SearchIcon, Skeleton } from '@shared/ui'
import { countryCodes, countryName, DEFAULT_COUNTRY, filterBanks, useBanks } from '../model/banks'
import { NotificationsRow } from './notifications-row'

type Step = { at: 'list' } | { at: 'pick' } | { at: 'leave'; bank: string }

/**
 * The connected accounts and what each is for; connecting another bank: pick it, then leave for
 * its consent page. The /accounts page on phones, a dialog over Home from tablet up.
 */
export function AccountsManager() {
  const [step, setStep] = useState<Step>({ at: 'list' })
  // Mock mode connects on the spot: these just arrived.
  const [justConnected, setJustConnected] = useState<string[]>([])
  const [country, setCountry] = useState(DEFAULT_COUNTRY)
  // Fetched from the start, so the bank list is usually ready by the time it's needed.
  const { banks, retry } = useBanks(country)

  if (step.at === 'pick') {
    return (
      <BankPicker
        country={country}
        onCountryChange={setCountry}
        banks={banks}
        onRetry={retry}
        onBack={() => setStep({ at: 'list' })}
        onPick={(bank) => setStep({ at: 'leave', bank })}
      />
    )
  }
  if (step.at === 'leave') {
    return (
      <ConnectBank
        bank={step.bank}
        country={country}
        onBack={() => setStep({ at: 'pick' })}
        onConnected={(ids) => {
          setJustConnected(ids)
          setStep({ at: 'list' })
        }}
      />
    )
  }
  return <AccountList justConnected={justConnected} onConnect={() => setStep({ at: 'pick' })} />
}

const roles = Object.entries(accountRoleLabels) as [AccountRole, string][]

function AccountList({ justConnected, onConnect }: { justConnected: string[]; onConnect: () => void }) {
  const request = useAccountsStore((state) => state.accounts)
  const loadAccounts = useAccountsStore((state) => state.loadAccounts)

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts])

  if (request.status === 'error' && !request.data) {
    return <LoadError message="Couldn’t load your accounts." onRetry={() => void loadAccounts()} />
  }

  return (
    <div className="flex flex-col gap-2.5">
      {request.data
        ? request.data.map((account) => <AccountRow key={account.id} account={account} isNew={justConnected.includes(account.id)} />)
        : <Skeleton className="h-28 w-full rounded-xl" />}
      {request.data?.length === 0 && <p className="m-0 py-3 text-muted-foreground">No accounts yet.</p>}
      <button
        type="button"
        onClick={onConnect}
        className="flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-border-input font-medium text-muted-foreground hover:border-foreground hover:text-foreground"
      >
        <span aria-hidden="true" className="text-lg leading-none">+</span>
        Connect a bank
      </button>
      <NotificationsRow />
    </div>
  )
}

/** One account: the bank and what it's for, its IBAN to copy, and its balance. */
function AccountRow({ account, isNew }: { account: Account; isNew: boolean }) {
  const setRole = useAccountsStore((state) => state.setRole)
  const [error, setError] = useState<string | null>(null)

  return (
    <section aria-label={account.institution} className="flex flex-col gap-2 rounded-xl border border-border-control bg-background p-3.5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-divider text-[15px] font-semibold">
          {account.institution.charAt(0).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{account.institution}</span>
            <RoleMenu value={account.role} onChange={async (role) => setError(await setRole(account.id, role))} />
            <span className="ml-auto flex-none text-[15px] font-medium">{formatMoney(account.balance)}</span>
          </span>
          {account.iban && <Iban iban={account.iban} />}
          {isNew && <span className="text-xs text-positive">Connected just now</span>}
        </span>
      </div>
      {error && <p role="alert" className="m-0 text-sm text-critical">{error}</p>}
    </section>
  )
}

const roleOptions = roles.map(([value, label]) => ({ value, label }))

/**
 * What the account is for, as a small tag; tapping it changes it (rarely needed). A just-connected
 * account has none yet, so the tag asks for one.
 */
function RoleMenu({ value, onChange }: { value: AccountRole | null; onChange: (role: AccountRole) => void }) {
  return (
    <Menu
      label="What this account is for"
      options={roleOptions}
      value={value ?? ('' as AccountRole)}
      onChange={(role) => role !== value && onChange(role)}
      triggerClassName={cn(
        'inline-flex h-6 flex-none items-center gap-1 rounded-full px-2 text-xs font-medium',
        value ? 'bg-divider text-muted-foreground hover:text-foreground' : 'bg-accent text-accent-foreground',
      )}
      trigger={(selected) => (
        <>
          {value ? selected : 'Choose a role'}
          <ChevronDownIcon width={12} height={12} className="flex-none" />
        </>
      )}
    />
  )
}

function StepHeader({ title, back, onBack }: { title: string; back: string; onBack: () => void }) {
  return (
    <div className="-ml-3 flex items-center gap-1">
      <button type="button" aria-label={back} onClick={onBack} className="flex size-11 items-center justify-center">
        <BackIcon />
      </button>
      <h2 className="m-0 text-[17px] leading-[22px] font-semibold">{title}</h2>
    </div>
  )
}

type BankPickerProps = {
  country: string
  onCountryChange: (country: string) => void
  banks: RequestState<Bank[]>
  onRetry: () => void
  onBack: () => void
  onPick: (bank: string) => void
}

const countryOptions = countryCodes.map((code) => ({ value: code, label: countryName(code) }))

function BankPicker({ country, onCountryChange, banks, onRetry, onBack, onPick }: BankPickerProps) {
  const [query, setQuery] = useState('')
  const shown = banks.data ? filterBanks(banks.data, query) : null
  const name = countryName(country)

  return (
    <div className="flex flex-col gap-2.5">
      <StepHeader title="Choose your bank" back="Back to accounts" onBack={onBack} />
      <Menu
        label="Country"
        options={countryOptions}
        value={country}
        onChange={onCountryChange}
        triggerClassName="flex h-11 items-center gap-1 self-start text-sm text-muted-foreground"
        trigger={(selected) => (
          <>
            Country: <span className="text-foreground">{selected}</span> · <span className="font-medium text-foreground underline-offset-4 hover:underline">Change</span>
          </>
        )}
      />
      <label className="flex h-11 items-center gap-2.5 rounded-md border border-border-input bg-background px-3 focus-within:border-foreground">
        <SearchIcon width={18} height={18} className="flex-none text-muted-foreground" />
        <input
          type="search"
          aria-label={`Search banks in ${name}`}
          placeholder={`Search banks in ${name}`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1 border-0 bg-transparent text-base font-medium outline-none placeholder:text-muted-foreground"
        />
      </label>
      {banks.status === 'error' && <LoadError message="Couldn’t load the banks." onRetry={onRetry} />}
      {banks.status === 'loading' && (
        <div aria-busy="true" aria-label="Loading banks" className="flex flex-col">
          {['w-2/3', 'w-1/2', 'w-3/4', 'w-3/5', 'w-2/5'].map((width) => (
            <div key={width} className="flex min-h-12 items-center border-b border-border px-1">
              <Skeleton className={cn('h-4', width)} />
            </div>
          ))}
        </div>
      )}
      {shown && (
        <div className="max-h-72 overflow-y-auto [scrollbar-color:var(--color-border-input)_transparent] [scrollbar-width:thin]">
          {shown.map((bank) => (
            <button
              key={bank.name}
              type="button"
              onClick={() => onPick(bank.name)}
              className="flex min-h-12 w-full items-center justify-between border-b border-border px-1 text-left font-medium hover:bg-divider/50"
            >
              {bank.name}
              <ChevronRightIcon width={18} height={18} className="text-muted-foreground" />
            </button>
          ))}
          {banks.data?.length === 0 && <p className="m-0 py-3 text-sm text-muted-foreground">No banks found for {name}.</p>}
          {banks.data?.length !== 0 && shown.length === 0 && <p className="m-0 py-3 text-sm text-muted-foreground">No bank matches that.</p>}
        </div>
      )}
    </div>
  )
}

type ConnectBankProps = { bank: string; country: string; onBack: () => void; onConnected: (ids: string[]) => void }

function ConnectBank({ bank, country, onBack, onConnected }: ConnectBankProps) {
  const loadAccounts = useAccountsStore((state) => state.loadAccounts)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const go = async () => {
    setPending(true)
    setError(null)
    try {
      const before = new Set(useAccountsStore.getState().accounts.data?.map((account) => account.id))
      const url = await connectAccount(bank, country)
      if (url) {
        // Off to the bank; it sends the browser back to the app when done.
        redirectTo(url)
        return
      }
      await loadAccounts({ force: true })
      const after = useAccountsStore.getState().accounts.data ?? []
      onConnected(after.filter((account) => !before.has(account.id)).map((account) => account.id))
    } catch (failure) {
      console.error(failure)
      setError(errorMessage(failure))
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 leading-[22px]">
      <StepHeader title={`Connect ${bank}`} back="Back to banks" onBack={onBack} />
      <p className="m-0 text-muted-foreground">
        You’ll sign in on {bank}’s own page and approve access. WIMM can read balances and transactions. It can’t move money.
      </p>
      {error && <p role="alert" className="m-0 text-sm text-critical">{error}</p>}
      <button
        type="button"
        onClick={() => void go()}
        disabled={pending}
        aria-busy={pending || undefined}
        className={cn('h-11 rounded-lg bg-accent px-4 font-medium text-accent-foreground', pending && 'opacity-60')}
      >
        Continue to {bank}
      </button>
    </div>
  )
}

/** The IBAN in groups of four, with a button to copy it (when the browser allows). */
function Iban({ iban }: { iban: string }) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const canCopy = typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(iban.replace(/\s+/g, ''))
      setCopied('yes')
    } catch (error) {
      console.error(error)
      setCopied('failed')
    }
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <span className="flex items-center gap-1">
      <span className="font-mono text-xs leading-[18px] whitespace-nowrap text-muted-foreground">{formatIban(iban)}</span>
      {canCopy && (
        <button
          type="button"
          aria-label="Copy IBAN"
          onClick={() => void copy()}
          className="-my-1 flex size-6 flex-none items-center justify-center rounded-sm text-muted-foreground hover:bg-divider hover:text-foreground"
        >
          <CopyIcon width={13} height={13} />
        </button>
      )}
      <span aria-live="polite" className="text-xs text-positive">
        {copied === 'yes' ? 'Copied' : copied === 'failed' ? <span className="text-critical">Couldn’t copy</span> : null}
      </span>
    </span>
  )
}
