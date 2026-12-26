import { format, startOfMonth, subMonths } from "date-fns"
import type { AnalyticsFilters } from "@/types"

export const defaultFilters: AnalyticsFilters = {
  queryType: "summary",
  startDate: format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM-dd"),
  endDate: format(new Date(), "yyyy-MM-dd"),
  interval: "month",
}
