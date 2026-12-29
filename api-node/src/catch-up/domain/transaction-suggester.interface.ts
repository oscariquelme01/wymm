import { SuggestionInput } from './suggestions'

export const TRANSACTION_SUGGESTER = 'TRANSACTION_SUGGESTER'

/** Asks an LLM for names and categories. */
export interface TransactionSuggester {
  /** False when not configured (no API key): callers skip silently. */
  readonly enabled: boolean
  /** Returns the model's raw answer (checked by parseSuggestions). */
  suggest(systemPrompt: string, items: SuggestionInput[]): Promise<unknown>
}
