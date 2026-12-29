import { useSearchParams } from 'react-router'
import { filtersFromSearch, filtersToSearch, type ActivityFilters } from './filters'

/**
 * The filters, kept in the URL (so back, forward and links work). Changes push a history entry,
 * except typing in the search, which replaces it.
 */
export function useActivityFilters(): [ActivityFilters, (patch: Partial<ActivityFilters>) => void] {
  const [params, setParams] = useSearchParams()
  const filters = filtersFromSearch(params)
  const update = (patch: Partial<ActivityFilters>) => {
    const onlySearch = Object.keys(patch).every((key) => key === 'q')
    setParams(filtersToSearch({ ...filters, ...patch }), { replace: onlySearch })
  }
  return [filters, update]
}
