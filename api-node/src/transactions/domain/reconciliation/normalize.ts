/**
 * Words that describe the payment instrument rather than the counterparty.
 * Kept deliberately tiny: anything bank-specific belongs in data, not here.
 */
const NOISE_WORDS = new Set(['TARJ', 'TARJETA', 'COMISION'])

/**
 * Reduces a bank description to the words that identify the counterparty:
 * uppercase, no accents, no punctuation, and no word containing a digit
 * (card masks, card numbers, amounts, references all carry digits).
 * Dots are removed rather than split on, so "S.L." and "SL" are the same word.
 */
export function normalizeDescription(description: string): string {
  return description
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .split(' ')
    .filter((word) => word && !/\d/.test(word) && !NOISE_WORDS.has(word))
    .join(' ')
}

/** Jaccard similarity of the word sets of two normalized descriptions (0..1). */
export function descriptionSimilarity(a: string, b: string): number {
  const wordsA = new Set(a.split(' ').filter(Boolean))
  const wordsB = new Set(b.split(' ').filter(Boolean))
  if (!wordsA.size || !wordsB.size) return 0

  let shared = 0
  for (const word of wordsA) if (wordsB.has(word)) shared++
  return shared / (wordsA.size + wordsB.size - shared)
}
