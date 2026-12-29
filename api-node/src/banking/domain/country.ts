/** ISO 3166 alpha-2 country code, uppercased; null when it isn't one. */
export function parseCountry(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z]{2}$/i.test(value.trim())
    ? value.trim().toUpperCase()
    : null
}
