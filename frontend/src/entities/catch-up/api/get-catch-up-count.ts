import { fetchValidatedJson } from '@shared/api'
import { catchUpCountSchema, type CatchUpCount } from '../model/catch-up-count.schema'
import { getCatchUpCountMock } from './get-catch-up-count.mock'

export function getCatchUpCount(): Promise<CatchUpCount> {
  if (import.meta.env.MODE === 'mock') return getCatchUpCountMock()
  return fetchValidatedJson('/catch-up/count', catchUpCountSchema)
}
