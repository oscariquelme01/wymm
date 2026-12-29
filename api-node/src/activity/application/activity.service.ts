import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import {
  ACTIVITY_READ_MODEL,
  type ActivityReadModel,
} from '../domain/activity-read-model.interface'
import {
  ActivityItem,
  buildActivityItems,
  matchesFilters,
  parseActivityFilters,
} from '../domain/activity-item'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'

/** Every transaction, newest first, a group as one item. Read-only. */
@Injectable()
export class ActivityService {
  constructor(
    @Inject(ACTIVITY_READ_MODEL)
    private readonly readModel: ActivityReadModel
  ) {}

  async list(
    query: Record<string, unknown>
  ): Promise<{ items: ActivityItem[] }> {
    const parsed = parseActivityFilters(query)
    if ('error' in parsed) throw new BadRequestException(parsed.error)
    const { filters } = parsed
    const rows = await this.readModel.findRows({
      from: filters.from,
      to: filters.to,
    })
    return {
      items: buildActivityItems(rows).filter((item) =>
        matchesFilters(item, filters)
      ),
    }
  }

  /** `id`: a transaction (its group's item when grouped) or a group. */
  async findOne(id: string): Promise<ActivityItem> {
    const item = buildActivityItems(await this.readModel.findRowsOf(id)).find(
      (candidate) =>
        candidate.id === id ||
        candidate.members.some((member) => member.id === id)
    )
    if (!item) throw new EntityNotFoundException('Activity item', id)
    return item
  }
}
