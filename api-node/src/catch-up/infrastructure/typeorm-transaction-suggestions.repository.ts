import { TypeORMBaseRepository } from 'src/db/infrastructure/typeorm-base.repository'
import { APP_MODULES } from 'src/common/app-constants'
import { TransactionSuggestion } from '../domain/transaction-suggestion.entity'
import {
  NewSuggestion,
  TransactionSuggestionsRepository,
} from '../domain/transaction-suggestions.repository.interface'

export class TypeORMTransactionSuggestionsRepository
  extends TypeORMBaseRepository<TransactionSuggestion>
  implements TransactionSuggestionsRepository
{
  protected module = APP_MODULES.TRANSACTION_SUGGESTIONS

  async upsertMany(suggestions: NewSuggestion[]): Promise<void> {
    if (!suggestions.length) return
    await this.repository().upsert(suggestions, {
      conflictPaths: ['transactionId'],
    })
  }
}
