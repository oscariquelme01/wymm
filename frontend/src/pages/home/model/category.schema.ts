import { z } from 'zod'

// Response of `GET /categories`.

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  /** Inherited from the root. */
  kind: z.enum(['expense', 'income', 'excluded']),
  /** The fixed roots: can't be renamed, moved or deleted. */
  isSystem: z.boolean(),
  /** Roots only: `food_dining`. */
  systemKey: z.string().nullable(),
})

export const categoryListSchema = z.array(categorySchema)

export type Category = z.infer<typeof categorySchema>
