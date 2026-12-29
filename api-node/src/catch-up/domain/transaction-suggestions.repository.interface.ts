import { BaseRepository } from 'src/db/domain/base.repository.interface'
import { TransactionSuggestion } from './transaction-suggestion.entity'

export const TRANSACTION_SUGGESTIONS_REPOSITORY =
  'TRANSACTION_SUGGESTIONS_REPOSITORY'

export type NewSuggestion = Pick<
  TransactionSuggestion,
  'transactionId' | 'name' | 'categoryId' | 'confidence' | 'reasoning'
>

export interface TransactionSuggestionsRepository extends BaseRepository<TransactionSuggestion> {
  /** Inserts, or replaces the transaction's existing suggestion. */
  upsertMany(suggestions: NewSuggestion[]): Promise<void>
}
