import { CategoryNode, CategoryTree } from 'src/categories/domain/category-tree'
import { NewSuggestion } from './transaction-suggestions.repository.interface'
import { SUGGESTION_CONFIDENCES } from './transaction-suggestion.entity'

/**
 * LLM suggestions for unreviewed transactions: the prompt, what we send and
 * how we check the answer. Pure, so it's unit-tested; the API call lives in
 * the infrastructure adapter.
 */

export const SUGGESTION_BATCH_SIZE = 50

/** What the model sees for one transaction. */
export type SuggestionInput = {
  id: string
  /** Signed euros: money in > 0. */
  amount: number
  /** YYYY-MM-DD */
  date: string
  /** Bank text with card numbers and IBANs masked. */
  description: string
  counterpartyName: string | null
}

export type PromptCategory = CategoryNode & { id?: string; name: string }

/** Hides IBANs ("[IBAN]") and long digit runs like card numbers ("…"). */
export function maskSensitive(text: string): string {
  return text
    .replace(/\b[A-Z]{2}\d{2}(?: ?\d{4}){4,7}(?: ?\d{1,4})?\b/g, '[IBAN]')
    .replace(/\d{4}(?:[ -]\d{4}){2,}|\d{6,}/g, '…')
}

export function buildSystemPrompt(categories: PromptCategory[]): string {
  const tree = new CategoryTree(categories)
  const byId = new Map(categories.map((category) => [category.id, category]))
  const path = (category: PromptCategory): string => {
    const names = [category.name]
    const seen = new Set<string>()
    let parent = category.parentId ? byId.get(category.parentId) : undefined
    while (parent && !seen.has(parent.id!)) {
      seen.add(parent.id!)
      names.unshift(parent.name)
      parent = parent.parentId ? byId.get(parent.parentId) : undefined
    }
    return names.join(' > ')
  }
  const lines = categories
    .filter((category) => category.id && tree.kindOf(category.id))
    .map((category) => ({
      path: path(category),
      line: `${category.id} — ${path(category)} (${tree.kindOf(category.id!)})`,
    }))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map(({ line }) => line)

  return `You name and categorize Spanish bank transactions for a personal finance app.

For each transaction you get (amount in euros: negative is money out, positive is money in), return:
- name: a short human label, like the merchant ("Mercadona") or "Bizum from Ana". Never a full sentence.
- categoryId: an id from the list below, or null.
- confidence: "high" only when the merchant clearly implies the category, "medium" when it's likely, "low" when guessing.
- reasoning: one short sentence.

Rules:
- If the description doesn't say what was bought, set categoryId to null. That includes marketplaces (Amazon, AliExpress, Wallapop), payment processors (SumUp, Square, PayPal), Bizums and transfers to or from people.
- Ignore the bank's own category text inside descriptions (e.g. "PAGO CON TARJETA EN RESTAURANTES Y CAFETERIAS" is often wrong).
- Income categories only apply to money in.

Categories (id — path (kind)):
${lines.join('\n')}`
}

/**
 * Checks the model's answer (the tool input, `{ suggestions: [...] }`):
 * unknown or repeated ids and entries without a valid confidence are
 * dropped; an unknown category, or an income category on money out,
 * becomes null.
 */
export function parseSuggestions(
  raw: unknown,
  items: SuggestionInput[],
  categories: PromptCategory[]
): NewSuggestion[] {
  const list = (raw as { suggestions?: unknown } | null)?.suggestions
  if (!Array.isArray(list)) return []
  const tree = new CategoryTree(categories)
  const amounts = new Map(items.map((item) => [item.id, item.amount]))
  const result: NewSuggestion[] = []

  for (const entry of list as Array<Record<string, unknown> | null>) {
    if (!entry || typeof entry !== 'object') continue
    const { id, name, categoryId, confidence, reasoning } = entry
    if (typeof id !== 'string' || !amounts.has(id)) continue
    if (result.some((suggestion) => suggestion.transactionId === id)) continue
    if (!SUGGESTION_CONFIDENCES.includes(confidence as never)) continue

    const kind = typeof categoryId === 'string' ? tree.kindOf(categoryId) : null
    const fits = kind && !(kind === 'income' && amounts.get(id)! < 0)
    result.push({
      transactionId: id,
      name: (typeof name === 'string' && name.trim()) || null,
      categoryId: fits ? (categoryId as string) : null,
      confidence: confidence as NewSuggestion['confidence'],
      reasoning:
        typeof reasoning === 'string' ? reasoning.trim().slice(0, 300) : '',
    })
  }
  return result
}

/** The model's answer format, forced through tool use. */
export const SUGGESTIONS_TOOL = {
  name: 'save_suggestions',
  description: 'Save one suggestion per transaction.',
  input_schema: {
    type: 'object',
    properties: {
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: ['string', 'null'] },
            categoryId: { type: ['string', 'null'] },
            confidence: { type: 'string', enum: SUGGESTION_CONFIDENCES },
            reasoning: { type: 'string' },
          },
          required: ['id', 'name', 'categoryId', 'confidence', 'reasoning'],
        },
      },
    },
    required: ['suggestions'],
  },
}
