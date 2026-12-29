import { describe, expect, it } from 'vitest'
import { formatIban } from '@entities/account'

describe('formatIban', () => {
  it('groups in fours, upper case, whatever spacing it came with', () => {
    expect(formatIban('ES9101820000000000001234')).toBe('ES91 0182 0000 0000 0000 1234')
    expect(formatIban('es91 0182 000000000000 1234')).toBe('ES91 0182 0000 0000 0000 1234')
    expect(formatIban('DE89370400440532013000')).toBe('DE89 3704 0044 0532 0130 00')
  })
})
