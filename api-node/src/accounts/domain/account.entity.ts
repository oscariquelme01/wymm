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
  /** The bank's account uid: changes with every consent (session). */
  externalId: string
  /** Without spaces. Null when the bank doesn't send one. */
  iban: string | null
  /**
   * Enable Banking's account identification hash: the same across consents.
   * Identifies accounts without an IBAN when the bank is reconnected.
   */
  identificationHash: string | null
  session: Session
}
