import BaseModel from 'src/db/domain/base.entity'
import { Session } from 'src/sessions/domain/session.entity'

/**
 * What an account is for. 'treasury' holds the money set aside (taxes,
 * reserves); at most one account has it. Null: not assigned yet.
 */
export type AccountRole = 'treasury' | 'needs' | 'wants'
export const ACCOUNT_ROLES: AccountRole[] = ['treasury', 'needs', 'wants']

export interface Account extends BaseModel {
  name: string
  currency: string
  role: AccountRole | null
  institution: string
  balance: number
  externalId: string
  iban: string
  session: Session
}
