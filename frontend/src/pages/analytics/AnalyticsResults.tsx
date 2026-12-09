import { format } from "date-fns"
import { TrendingUp, TrendingDown, DollarSign, BarChart3 } from "lucide-react"
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { cn, formatCurrency } from "@/lib/utils"
import {
  tooltipItemStyle,
  tooltipLabelStyle,
  tooltipStyle,
} from "@/lib/chart-tooltip"
import type { AnalyticsResult } from "@/types"

interface AnalyticsResultsProps {
  result: AnalyticsResult | null
  loading: boolean
  error: string | null
}

function ResultSkeleton() {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="space-y-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
      </CardContent>
    </Card>
  )
}


function Stat({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string
  value: number
  tone: "positive" | "negative" | "neutral"
  icon: typeof DollarSign
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="flex items-center gap-3">
          <div
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-lg",
              tone === "positive" && "bg-emerald-100 dark:bg-emerald-900/30",
              tone === "negative" && "bg-red-100 dark:bg-red-900/30",
              tone === "neutral" && "bg-muted"
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5",
                tone === "positive" && "text-emerald-600 dark:text-emerald-400",
                tone === "negative" && "text-red-600 dark:text-red-400",
                tone === "neutral" && "text-muted-foreground"
              )}
            />
          </div>
          <span className="text-3xl font-bold">{formatCurrency(value)}</span>
        </CardTitle>
      </CardHeader>
    </Card>
  )
}

function SummaryResult({
  result,
}: {
  result: Extract<AnalyticsResult, { kind: "summary" }>
}) {
  const { summary } = result
  const net = summary.net
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Income" value={summary.income} tone="positive" icon={TrendingUp} />
        <Stat label="Spending" value={summary.spending} tone="negative" icon={TrendingDown} />
        <Stat
          label="Net"
          value={net}
          tone={net >= 0 ? "positive" : "negative"}
          icon={DollarSign}
        />
      </div>
      <Card>
        <CardContent className="space-y-1 pt-6 text-sm text-muted-foreground">
          <p>
            <span
              className={cn(
                "font-medium",
                summary.unreviewed.count > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-foreground"
              )}
            >
              {summary.unreviewed.count} unreviewed
            </span>{" "}
            (net {formatCurrency(summary.unreviewed.total)}): uncategorized or
            non-EUR, not counted above.
          </p>
          <p>
            <span className="font-medium text-foreground">
              {summary.excluded.count} excluded
            </span>{" "}
            (net {formatCurrency(summary.excluded.total)}): transfers and
            savings, never counted.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function TimeseriesResult({
  result,
}: {
  result: Extract<AnalyticsResult, { kind: "timeseries" }>
}) {
  const dateFormat =
    result.interval === "day"
      ? "MMM dd"
      : result.interval === "week"
        ? "MMM dd"
        : "MMM yyyy"

  const chartData = result.data.map((point) => ({
    date: format(new Date(point.date), dateFormat),
    income: point.income,
    spending: point.spending,
  }))

  const useLineChart = chartData.length > 31

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-muted-foreground" />
          Income vs spending
        </CardTitle>
        <CardDescription>
          {result.data.length} data points ({result.interval}ly interval)
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-80 w-full">
          {chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              No data available for this period
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {useLineChart ? (
                <LineChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    fontSize={12}
                    stroke="var(--muted-foreground)"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCurrency(v)}
                    fontSize={12}
                    stroke="var(--muted-foreground)"
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                    formatter={(value: number | undefined) =>
                      formatCurrency(value ?? 0)
                    }
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="income"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                    name="Income"
                  />
                  <Line
                    type="monotone"
                    dataKey="spending"
                    stroke="#ef4444"
                    strokeWidth={2}
                    dot={false}
                    name="Spending"
                  />
                </LineChart>
              ) : (
                <BarChart data={chartData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    fontSize={12}
                    stroke="var(--muted-foreground)"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCurrency(v)}
                    fontSize={12}
                    stroke="var(--muted-foreground)"
                  />
                  <Tooltip
                    cursor={{ fill: "var(--accent)" }}
                    contentStyle={tooltipStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                    formatter={(value: number | undefined) =>
                      formatCurrency(value ?? 0)
                    }
                  />
                  <Legend />
                  <Bar
                    dataKey="income"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    name="Income"
                  />
                  <Bar
                    dataKey="spending"
                    fill="#ef4444"
                    radius={[4, 4, 0, 0]}
                    name="Spending"
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function AnalyticsResults({ result, loading, error }: AnalyticsResultsProps) {
  if (loading) {
    return <ResultSkeleton />
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          <span className="font-medium">Error:</span> {error}
        </AlertDescription>
      </Alert>
    )
  }

  if (!result) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <BarChart3 className="mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm font-medium text-muted-foreground">
              No results yet
            </p>
            <p className="text-xs text-muted-foreground/70">
              Configure your filters above and run a query to see results
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  switch (result.kind) {
    case "summary":
      return <SummaryResult result={result} />
    case "timeseries":
      return <TimeseriesResult result={result} />
  }
}

export default AnalyticsResults
