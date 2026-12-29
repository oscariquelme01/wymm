import { fetchValidatedJson } from '@shared/api'
import { catchUpListSchema, type CatchUpItem } from '../model/catch-up.schema'
import { listCatchUpMock } from './list-catch-up.mock'

/** What's waiting for review, oldest first. */
export async function listCatchUp(): Promise<CatchUpItem[]> {
  if (import.meta.env.MODE === 'mock') return listCatchUpMock()
  return (await fetchValidatedJson('/catch-up', catchUpListSchema)).items
}
