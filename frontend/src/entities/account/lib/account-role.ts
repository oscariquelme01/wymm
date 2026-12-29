import type { Account, AccountRole } from '../model/account.schema'

export const accountRoleLabels: Record<AccountRole, string> = {
  treasury: 'Treasury',
  needs: 'Needs',
  wants: 'Wants',
}

const roleOrder: Record<AccountRole, number> = { treasury: 0, needs: 1, wants: 2 }

/** Treasury, Needs, Wants, then accounts without a role; by bank within each. */
export function sortAccounts(accounts: readonly Account[]): Account[] {
  return [...accounts].sort((a, b) => {
    const byRole = (a.role ? roleOrder[a.role] : 3) - (b.role ? roleOrder[b.role] : 3)
    return byRole || a.institution.localeCompare(b.institution)
  })
}

/** `Treasury`, or the bank's name until a role is chosen. */
export function accountTitle(account: Account): string {
  return account.role ? accountRoleLabels[account.role] : account.institution
}

export function totalBalance(accounts: readonly Account[]): number {
  return Math.round(accounts.reduce((sum, account) => sum + account.balance * 100, 0)) / 100
}

/** `Treasury · Sabadell`; just the bank until the account has a role. */
export function accountLabel(account: { institution: string; role: AccountRole | null }): string {
  return account.role ? `${accountRoleLabels[account.role]} · ${account.institution}` : account.institution
}
