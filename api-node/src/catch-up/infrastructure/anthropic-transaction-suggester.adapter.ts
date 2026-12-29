import { Injectable, Logger } from '@nestjs/common'
import { env } from 'src/config/env'
import { TransactionSuggester } from '../domain/transaction-suggester.interface'
import { SuggestionInput, SUGGESTIONS_TOOL } from '../domain/suggestions'
import { ExternalServiceException } from 'src/common/exceptions/domain-exceptions'

const MESSAGES_URL = 'https://api.anthropic.com/v1/messages'
const TIMEOUT_MS = 120_000

type MessagesResponse = {
  content?: Array<{ type: string; name?: string; input?: unknown }>
}

/** Anthropic Messages API over fetch, answer forced through a tool. */
@Injectable()
export class AnthropicTransactionSuggester implements TransactionSuggester {
  private readonly logger = new Logger(AnthropicTransactionSuggester.name)
  readonly enabled: boolean

  constructor() {
    this.enabled = !!env.anthropic.apiKey
    if (!this.enabled) {
      this.logger.warn(
        'ANTHROPIC_API_KEY is not set: transaction suggestions are disabled'
      )
    }
  }

  async suggest(
    systemPrompt: string,
    items: SuggestionInput[]
  ): Promise<unknown> {
    const response = await fetch(MESSAGES_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.anthropic.apiKey ?? '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: env.anthropic.model,
        max_tokens: 8192,
        system: systemPrompt,
        tools: [SUGGESTIONS_TOOL],
        tool_choice: { type: 'tool', name: SUGGESTIONS_TOOL.name },
        messages: [{ role: 'user', content: JSON.stringify(items) }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) {
      throw new ExternalServiceException(
        'Anthropic',
        `${response.status} ${(await response.text()).slice(0, 500)}`
      )
    }
    const body = (await response.json()) as MessagesResponse
    return body.content?.find(
      (block) =>
        block.type === 'tool_use' && block.name === SUGGESTIONS_TOOL.name
    )?.input
  }
}
