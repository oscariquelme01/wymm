import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common'
import { PUSH_SENDER, type PushSender } from '../domain/push-sender.interface'
import {
  PUSH_SUBSCRIPTIONS_REPOSITORY,
  type PushSubscriptionsRepository,
} from '../domain/push-subscriptions.repository.interface'
import { parseEndpoint, parseSubscription, PushPayload } from '../domain/push'

/** Push services answer these when a subscription no longer exists. */
const GONE = [404, 410]

/** Browser subscriptions and sending them notifications. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name)

  constructor(
    @Inject(PUSH_SENDER) private readonly sender: PushSender,
    @Inject(PUSH_SUBSCRIPTIONS_REPOSITORY)
    private readonly subscriptions: PushSubscriptionsRepository
  ) {}

  publicKey(): { publicKey: string } {
    if (!this.sender.publicKey) throw this.notConfigured()
    return { publicKey: this.sender.publicKey }
  }

  async subscribe(body: unknown): Promise<void> {
    const parsed = parseSubscription(body)
    if ('error' in parsed) throw new BadRequestException(parsed.error)
    await this.subscriptions.upsertByEndpoint(parsed.subscription)
  }

  async unsubscribe(body: unknown): Promise<void> {
    const endpoint = parseEndpoint(body)
    if (!endpoint) throw new BadRequestException('endpoint is required')
    await this.subscriptions.delete({ endpoint })
  }

  async sendTest(payload: PushPayload): Promise<void> {
    if (!this.sender.enabled) throw this.notConfigured()
    await this.sendToAll(payload)
  }

  /**
   * Sends to every subscription; one that's gone (404/410) is deleted,
   * other failures are logged. Never throws; a no-op when disabled.
   */
  async sendToAll(payload: PushPayload): Promise<void> {
    if (!this.sender.enabled) return
    for (const subscription of await this.subscriptions.find()) {
      try {
        await this.sender.send(subscription, payload)
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status !== undefined && GONE.includes(status)) {
          await this.subscriptions.delete({ id: subscription.id })
          this.logger.log(`Removed an expired push subscription (${status})`)
        } else {
          this.logger.warn(
            `Push failed${status ? ` (${status})` : ''}: ${e instanceof Error ? e.message : String(e)}`
          )
        }
      }
    }
  }

  private notConfigured() {
    return new ServiceUnavailableException(
      'Push notifications are not configured (set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT)'
    )
  }
}
