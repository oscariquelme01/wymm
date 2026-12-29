import { Inject, Injectable, Logger } from '@nestjs/common'
import {
  CATCH_UP_READ_MODEL,
  type CatchUpReadModel,
} from '../domain/catch-up-read-model.interface'
import {
  TRANSACTION_SUGGESTER,
  type TransactionSuggester,
} from '../domain/transaction-suggester.interface'
import {
  TRANSACTION_SUGGESTIONS_REPOSITORY,
  type TransactionSuggestionsRepository,
} from '../domain/transaction-suggestions.repository.interface'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import {
  buildSystemPrompt,
  parseSuggestions,
  SUGGESTION_BATCH_SIZE,
} from '../domain/suggestions'

/**
 * Fills LLM suggestions for unreviewed transactions that have none: after
 * each sync (its new rows) and from `npm run suggest` (all of them). Never
 * throws: API errors are logged and the batch is skipped.
 */
@Injectable()
export class SuggestTransactionsUseCase {
  private readonly logger = new Logger(SuggestTransactionsUseCase.name)

  constructor(
    @Inject(CATCH_UP_READ_MODEL)
    private readonly readModel: CatchUpReadModel,
    @Inject(TRANSACTION_SUGGESTER)
    private readonly suggester: TransactionSuggester,
    @Inject(TRANSACTION_SUGGESTIONS_REPOSITORY)
    private readonly suggestions: TransactionSuggestionsRepository,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categories: CategoriesRepository
  ) {}

  /** @param ids only these transactions (e.g. a sync's inserts); all when omitted. Returns how many were stored. */
  async execute(ids?: string[]): Promise<number> {
    if (!this.suggester.enabled || ids?.length === 0) return 0
    try {
      const items = await this.readModel.findUnsuggested(ids)
      if (!items.length) return 0
      const categories = await this.categories.find()
      const prompt = buildSystemPrompt(categories)

      let stored = 0
      for (let i = 0; i < items.length; i += SUGGESTION_BATCH_SIZE) {
        const batch = items.slice(i, i + SUGGESTION_BATCH_SIZE)
        try {
          const raw = await this.suggester.suggest(prompt, batch)
          const parsed = parseSuggestions(raw, batch, categories)
          await this.suggestions.upsertMany(parsed)
          stored += parsed.length
        } catch (e) {
          this.logger.error(
            `Suggestions for ${batch.length} transaction(s) failed: ${e instanceof Error ? e.message : String(e)}`
          )
        }
      }
      this.logger.log(`Stored ${stored} suggestion(s) for ${items.length}`)
      return stored
    } catch (e) {
      this.logger.error(
        `Suggestions failed: ${e instanceof Error ? e.message : String(e)}`
      )
      return 0
    }
  }
}
