import { PendingAuthStates } from './pending-auth-states'

describe('PendingAuthStates', () => {
  const HOUR = 60 * 60 * 1000

  it('accepts an issued state once, within an hour', () => {
    const states = new PendingAuthStates()
    const fresh = states.create(0)
    const stale = states.create(0)
    expect(states.consume(fresh, HOUR - 1)).toBe(true)
    expect(states.consume(fresh, HOUR - 1)).toBe(false) // used
    expect(states.consume(stale, HOUR)).toBe(false) // expired
    expect(states.consume('never-issued')).toBe(false)
    expect(states.consume(undefined)).toBe(false)
  })
})
