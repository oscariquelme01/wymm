/**
 * A typed amount: `630`, `630,5`, `1.234,56`, `1,234.56`, `−120`, `+80`, `€ 42`. With both
 * separators the last is the decimal point; a lone comma is a decimal comma. `NaN` otherwise.
 */
export function parseMoney(text: string): number {
  let value = text.replace(/[\s€\u00a0]/g, '').replace(/^\u2212/, '-').replace(/^\+/, '')
  if (!value) return Number.NaN
  const comma = value.lastIndexOf(',')
  const dot = value.lastIndexOf('.')
  if (comma !== -1 && dot !== -1) {
    const decimal = comma > dot ? ',' : '.'
    value = value.split(decimal === ',' ? '.' : ',').join('').replace(decimal, '.')
  } else if (comma !== -1) {
    value = (value.match(/,/g)?.length ?? 0) === 1 ? value.replace(',', '.') : value.split(',').join('')
  }
  return /^-?(\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : Number.NaN
}
