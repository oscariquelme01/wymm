import BaseModel from 'src/db/domain/base.entity'

export type SuggestionConfidence = 'low' | 'medium' | 'high'
export const SUGGESTION_CONFIDENCES: SuggestionConfidence[] = [
  'low',
  'medium',
  'high',
]

/**
 * What the LLM proposes for an unreviewed transaction (at most one per
 * transaction). Shown on its catch-up card; deleted once the user resolves it.
 */
export interface TransactionSuggestion extends BaseModel {
  transactionId: string
  name: string | null
  /** Null when the description doesn't say what was bought. */
  categoryId: string | null
  confidence: SuggestionConfidence
  /** One short sentence. */
  reasoning: string
}
