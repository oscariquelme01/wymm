import { z } from 'zod'

// Response of `GET /categories`.

export const categoryKindSchema = z.enum(['expense', 'income', 'excluded'])

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  /** Inherited from the root. `excluded`: counts as neither income nor spending. */
  kind: categoryKindSchema,
  /** Fixed by the app (the roots, and a few children like Taxes): can't be renamed, moved or deleted. */
  isSystem: z.boolean(),
  /** System categories only: `food_dining`, `transfers`, `taxes`. */
  systemKey: z.string().nullable(),
})

export const categoryListSchema = z.array(categorySchema)

export type CategoryKind = z.infer<typeof categoryKindSchema>
export type Category = z.infer<typeof categorySchema>
