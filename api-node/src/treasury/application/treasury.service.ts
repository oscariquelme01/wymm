import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common'
import {
  ACCOUNTS_REPOSITORY,
  type AccountsRepository,
} from 'src/accounts/domain/accounts.repository.interface'
import {
  TAX_ENTRIES_REPOSITORY,
  type TaxEntriesRepository,
  type TaxEntryListItem,
} from 'src/transactions/domain/tax-entries.repository.interface'
import {
  ANALYTICS_READ_MODEL,
  type AnalyticsReadModel,
} from 'src/analytics/domain/analytics-read-model.interface'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from 'src/categories/domain/categories.repository.interface'
import { TaxDetailsService } from 'src/transactions/application/tax-details.service'
import { CategoryTree } from 'src/categories/domain/category-tree'
import { buildUnits } from 'src/analytics/domain/units'
import { availableOf, RATES, round2 } from 'src/transactions/domain/tax'
import { Tax, TAXES } from 'src/transactions/domain/tax-entry.entity'
import { treasuryYear, TreasuryYear } from '../domain/treasury-year'

export type TreasuryView = {
  /** Null until an account has the Treasury role. */
  accountId: string | null
  institution: string | null
  balance: number | null
  /** Money in the balance that isn't the user's. */
  reserves: Record<Tax, number>
  /** Balance minus both reserves. */
  available: number | null
  rates: typeof RATES
  /** This calendar year so far. */
  year: TreasuryYear
}

export const DEFAULT_ENTRIES_LIMIT = 20
export const MAX_ENTRIES_LIMIT = 100

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Today (YYYY-MM-DD) in Spain, where the taxes are. */
export function madridToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function lastDayOfMonth(month: string): string {
  const [year, m] = month.split('-').map(Number)
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10)
}

/** The Treasury account and its tax reserves. */
@Injectable()
export class TreasuryService {
  constructor(
    @Inject(ACCOUNTS_REPOSITORY)
    private readonly accounts: AccountsRepository,
    @Inject(TAX_ENTRIES_REPOSITORY)
    private readonly entries: TaxEntriesRepository,
    private readonly taxDetails: TaxDetailsService,
    @Inject(ANALYTICS_READ_MODEL)
    private readonly analytics: AnalyticsReadModel,
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categories: CategoriesRepository
  ) {}

  async get(now = new Date()): Promise<TreasuryView> {
    const account = await this.accounts.findOneBy({ role: 'treasury' })
    const reserves = await this.taxDetails.reserves()
    return {
      accountId: account?.id ?? null,
      institution: account?.institution ?? null,
      balance: account ? account.balance : null,
      reserves,
      available: account ? availableOf(account.balance, reserves) : null,
      rates: RATES,
      year: await this.year(now),
    }
  }

  async listEntries(query: {
    limit?: string
    before?: string
  }): Promise<{ items: TaxEntryListItem[]; hasMore: boolean }> {
    const limit =
      query.limit === undefined || query.limit === ''
        ? DEFAULT_ENTRIES_LIMIT
        : Number(query.limit)
    if (!Number.isInteger(limit) || limit < 1) {
      throw new BadRequestException('limit must be a positive integer')
    }
    const before = query.before || undefined
    if (before !== undefined && !UUID.test(before)) {
      throw new BadRequestException('before must be an entry id')
    }
    const take = Math.min(limit, MAX_ENTRIES_LIMIT)
    const page = await this.entries.page({ limit: take + 1, before })
    if (!page) throw new BadRequestException('before must be an entry id')
    return { items: page.slice(0, take), hasMore: page.length > take }
  }

  /** Body: { tax: 'vat' | 'irpf', amount (signed, ≠ 0), note }. */
  async adjust(body: unknown, now = new Date()): Promise<TreasuryView> {
    const { tax, amount, note } = (body ?? {}) as Record<string, unknown>
    if (!TAXES.includes(tax as Tax)) {
      throw new BadRequestException("tax must be 'vat' or 'irpf'")
    }
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      round2(amount) === 0
    ) {
      throw new BadRequestException('amount must be a number other than 0')
    }
    if (note !== undefined && note !== null && typeof note !== 'string') {
      throw new BadRequestException('note must be a string or null')
    }
    if (!(await this.accounts.findOneBy({ role: 'treasury' }))) {
      throw new ConflictException('There is no Treasury account')
    }
    await this.entries.save({
      transactionId: null,
      type: 'adjustment',
      tax: tax as Tax,
      amount: round2(amount),
      date: madridToday(now),
      note: note?.trim() || null,
    })
    return this.get(now)
  }

  private async year(now: Date): Promise<TreasuryYear> {
    const today = madridToday(now)
    const lastMonth = today.slice(0, 7)
    const from = `${today.slice(0, 4)}-01-01`
    const to = lastDayOfMonth(lastMonth)
    const categories = await this.categories.find()
    const taxesCategoryId =
      categories.find((category) => category.systemKey === 'taxes')?.id ?? null
    const units = buildUnits(
      await this.analytics.findRows({ from, to }),
      taxesCategoryId
    ).filter((unit) => unit.date >= from && unit.date <= to)
    return treasuryYear({
      entries: await this.entries.findBetween(from, to),
      units,
      tree: new CategoryTree(categories),
      taxesCategoryId,
      lastMonth,
    })
  }
}
