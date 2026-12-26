import { Inject, Injectable } from '@nestjs/common'
import {
  CATCH_UP_READ_MODEL,
  type CatchUpReadModel,
} from '../domain/catch-up-read-model.interface'

export type CatchUpCount = { count: number }

@Injectable()
export class CatchUpService {
  constructor(
    @Inject(CATCH_UP_READ_MODEL)
    private readonly readModel: CatchUpReadModel
  ) {}

  async count(): Promise<CatchUpCount> {
    return { count: await this.readModel.countItems() }
  }
}
