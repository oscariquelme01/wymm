/** `ES91 0182 0000 0000 0000 1234`: upper case, in groups of four. */
export function formatIban(iban: string): string {
  return iban.replace(/\s+/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ')
}
