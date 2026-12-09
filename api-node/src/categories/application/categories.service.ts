import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common'
import {
  CATEGORIES_REPOSITORY,
  type CategoriesRepository,
} from '../domain/categories.repository.interface'
import { Category, CategoryKind } from '../domain/category.entity'
import { CategoryTree } from '../domain/category-tree'
import { EntityNotFoundException } from 'src/common/exceptions/domain-exceptions'

/** What the API returns: every category with its inherited kind. */
export type CategoryView = {
  id: string
  name: string
  parentId: string | null
  kind: CategoryKind | null
  /** Static root: read-only. */
  isSystem: boolean
  systemKey: string | null
}

export type CreateCategoryInput = { name?: unknown; parentId?: unknown }
export type UpdateCategoryInput = { name?: unknown; parentId?: unknown }

/**
 * The category tree has static roots (seeded by the migration) and user
 * categories below them. Roots can't be created, renamed, moved or deleted;
 * deleting a user category moves its children and transactions to its parent.
 */
@Injectable()
export class CategoriesService {
  constructor(
    @Inject(CATEGORIES_REPOSITORY)
    private readonly categories: CategoriesRepository
  ) {}

  async findAll(): Promise<CategoryView[]> {
    const all = await this.categories.find({
      order: { createdAt: 'ASC' },
    })
    const tree = new CategoryTree(all)
    return all.map((category) => this.toView(category, tree))
  }

  async findOne(id: string): Promise<CategoryView> {
    const all = await this.categories.find()
    const category = all.find((candidate) => candidate.id === id)
    if (!category) throw new EntityNotFoundException('Category', id)
    return this.toView(category, new CategoryTree(all))
  }

  async create(input: CreateCategoryInput): Promise<CategoryView> {
    const name = this.parseName(input.name)
    if (typeof input.parentId !== 'string' || !input.parentId) {
      throw new BadRequestException(
        'parentId is required: new categories go under an existing category'
      )
    }
    await this.getOrFail(input.parentId, 'Parent category')
    const created = await this.categories.save({
      name,
      parentId: input.parentId,
      kind: null,
      systemKey: null,
    })
    return this.findOne(created.id!)
  }

  async update(id: string, input: UpdateCategoryInput): Promise<CategoryView> {
    const category = await this.getOrFail(id)
    this.assertNotSystem(category, 'changed')

    const changes: Partial<Category> = {}
    if (input.name !== undefined) changes.name = this.parseName(input.name)
    if (input.parentId !== undefined) {
      if (typeof input.parentId !== 'string' || !input.parentId) {
        throw new BadRequestException(
          'parentId must be an existing category: only the static roots have no parent'
        )
      }
      await this.getOrFail(input.parentId, 'Parent category')
      const tree = new CategoryTree(await this.categories.find())
      if (tree.wouldCreateCycle(id, input.parentId)) {
        throw new BadRequestException(
          'A category cannot be moved under itself or its own subcategory'
        )
      }
      changes.parentId = input.parentId
    }

    if (Object.keys(changes).length) {
      await this.categories.update({ id }, changes)
    }
    return this.findOne(id)
  }

  /** A8: children and transactions move to the parent, nothing is lost. */
  async remove(id: string): Promise<void> {
    const category = await this.getOrFail(id)
    this.assertNotSystem(category, 'deleted')
    await this.categories.deleteMovingContentsTo(id, category.parentId!)
  }

  private toView(category: Category, tree: CategoryTree): CategoryView {
    return {
      id: category.id!,
      name: category.name,
      parentId: category.parentId,
      kind: tree.kindOf(category.id!),
      isSystem: category.systemKey !== null,
      systemKey: category.systemKey,
    }
  }

  private async getOrFail(id: string, label = 'Category'): Promise<Category> {
    const category = await this.categories.findOneBy({ id })
    if (!category) throw new EntityNotFoundException(label, id)
    return category
  }

  private assertNotSystem(category: Category, action: string) {
    if (category.systemKey !== null) {
      throw new ForbiddenException(
        `"${category.name}" is a static root category and cannot be ${action}`
      )
    }
  }

  private parseName(name: unknown): string {
    if (typeof name !== 'string' || !name.trim()) {
      throw new BadRequestException('name must be a non-empty string')
    }
    return name.trim()
  }
}
