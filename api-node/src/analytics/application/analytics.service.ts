import { BadRequestException, Inject, Injectable } from '@nestjs/common'
import {
  ANALYTICS_READ_MODEL,
  type AnalyticsReadModel,
} from '../domain/analytics-read-model.interface'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import { CategoryTree } from 'src/categories/domain/category-tree'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'
import {
  buildUnits,
  Interval,
  INTERVALS,
  Summary,
  summarize,
  timeseries,
  TimeseriesPoint,
} from '../domain/units'

export type AnalyticsQuery = {
  startDate?: string
  endDate?: string
  categoryId?: string
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

@Injectable()
export class AnalyticsService {
  constructor(
    @Inject(ANALYTICS_READ_MODEL)
    private readonly readModel: AnalyticsReadModel,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categories: CategoriesRepository
  ) {}

  async summary(query: AnalyticsQuery): Promise<Summary> {
    const { units, tree, categoryIds, options } = await this.load(query)
    return summarize(units, tree, categoryIds, options)
  }

  async timeseries(
    query: AnalyticsQuery & { interval?: string }
  ): Promise<TimeseriesPoint[]> {
    const interval = (query.interval ?? 'month') as Interval
    if (!INTERVALS.includes(interval)) {
      throw new BadRequestException(
        `interval must be one of ${INTERVALS.join(', ')}`
      )
    }
    const { units, tree, options } = await this.load(query)
    return timeseries(units, tree, interval, options)
  }

  private async load(query: AnalyticsQuery) {
    const from = this.parseDate(query.startDate, 'startDate')
    const to = this.parseDate(query.endDate, 'endDate')
    const categories = await this.categories.find()
    const tree = new CategoryTree(categories)
    if (query.categoryId && !tree.has(query.categoryId)) {
      throw new EntityNotFoundException('Category', query.categoryId)
    }
    const units = buildUnits(
      await this.readModel.findRows({ from, to }),
      categories.find((category) => category.systemKey === 'taxes')?.id ?? null
    )
    return {
      units,
      tree,
      categoryIds: categories.map((category) => category.id!),
      options: { from, to, categoryId: query.categoryId },
    }
  }

  private parseDate(value: string | undefined, field: string) {
    if (value === undefined || value === '') return undefined
    // Accept full ISO timestamps from older clients; only the day matters.
    const day = value.slice(0, 10)
    if (!ISO_DATE.test(day) || Number.isNaN(Date.parse(day))) {
      throw new BadRequestException(`${field} must be a YYYY-MM-DD date`)
    }
    return day
  }
}
