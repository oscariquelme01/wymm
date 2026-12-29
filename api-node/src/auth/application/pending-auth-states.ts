import { Injectable } from '@nestjs/common'
import { randomUUID } from 'node:crypto'

const TTL_MS = 60 * 60 * 1000

/**
 * The OAuth `state` of each bank connection started by this process. The
 * callback must bring one back (once, within an hour); otherwise it wasn't
 * started here. In memory: a restart mid-connection just means connecting
 * again.
 */
@Injectable()
export class PendingAuthStates {
  private readonly expiries = new Map<string, number>()

  create(now = Date.now()): string {
    for (const [state, expiresAt] of this.expiries) {
      if (expiresAt <= now) this.expiries.delete(state)
    }
    const state = randomUUID()
    this.expiries.set(state, now + TTL_MS)
    return state
  }

  /** True when `state` was issued and hasn't expired; it can't be used again. */
  consume(state: unknown, now = Date.now()): boolean {
    if (typeof state !== 'string') return false
    const expiresAt = this.expiries.get(state)
    this.expiries.delete(state)
    return expiresAt !== undefined && expiresAt > now
  }
}
