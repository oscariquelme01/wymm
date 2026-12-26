import { z } from 'zod'

const envSchema = z.object({
  /** The API as the browser sees it. Default: the dev server's proxy and nginx's prefix. */
  apiBaseUrl: z.string().trim().min(1).default('/api'),
})

// Blank values (`VITE_API_BASE_URL=`) fall back to the default, like missing ones.
const read = (value: string | undefined) => value?.trim() || undefined

export const env = envSchema.parse({
  apiBaseUrl: read(import.meta.env.VITE_API_BASE_URL),
})
