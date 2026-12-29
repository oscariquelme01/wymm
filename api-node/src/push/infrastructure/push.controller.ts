import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common'
import { PushService } from '../application/push.service'
import { TEST_NOTIFICATION } from '../domain/push'

/** Web push: the browser subscribes with the VAPID public key. */
@Controller('push')
export class PushController {
  constructor(private readonly service: PushService) {}

  @Get('public-key')
  publicKey() {
    return this.service.publicKey()
  }

  /** Body: { endpoint, keys: { p256dh, auth } }. */
  @Post('subscriptions')
  @HttpCode(204)
  subscribe(@Body() body: unknown) {
    return this.service.subscribe(body)
  }

  /** Body: { endpoint }. Idempotent. */
  @Delete('subscriptions')
  @HttpCode(204)
  unsubscribe(@Body() body: unknown) {
    return this.service.unsubscribe(body)
  }

  @Post('test')
  @HttpCode(204)
  test() {
    return this.service.sendTest(TEST_NOTIFICATION)
  }
}
