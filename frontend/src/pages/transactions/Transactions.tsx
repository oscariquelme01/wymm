import { useCallback, useEffect, useMemo, useState } from "react"
import { format, startOfMonth } from "date-fns"
import { toast } from "sonner"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { DataTable } from "@/components/data-table"
import { getColumns, type TransactionsTableMeta } from "./columns"
import {
  fetchTransactions,
  fetchCategories,
  updateTransaction,
  createGroup,
  updateGroup,
  deleteGroup,
} from "@/services/api"
import type {
  Category,
  GroupCreate,
  Transaction,
  TransactionDirection,
} from "@/types"
import { GroupDialog } from "./GroupDialog"
import { Link2 } from "lucide-react"

function TransactionsPageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96" />
      <div className="flex gap-4 mt-6">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-24" />
      </div>
      <Skeleton className="h-150 w-full rounded-md" />
    </div>
  )
}

export default function Transactions() {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [startDate, setStartDate] = useState(
    format(startOfMonth(new Date()), "yyyy-MM-dd")
  )
  const [endDate, setEndDate] = useState(format(new Date(), "yyyy-MM-dd"))
  const [directionFilter, setDirectionFilter] = useState<
    TransactionDirection | "all"
  >("all")
  const [minAmount, setMinAmount] = useState("")
  const [maxAmount, setMaxAmount] = useState("")
  const [categoryFilter, setCategoryFilter] = useState<string>("all")

  // Editing state (only the description is editable; the rest is bank data)
  const [editingRowId, setEditingRowId] = useState<string | null>(null)
  const [editingDescription, setEditingDescription] = useState("")

  // Grouping
  const [groupCandidates, setGroupCandidates] = useState<Transaction[] | null>(
    null
  )
  const [clearSelection, setClearSelection] = useState<() => void>(
    () => () => {}
  )

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [txns, cats] = await Promise.all([
        fetchTransactions(
          startDate,
          endDate,
          directionFilter === "all" ? undefined : directionFilter,
          undefined,
          undefined,
          undefined,
          categoryFilter === "all" ? undefined : categoryFilter
        ),
        fetchCategories(),
      ])
      setTransactions(txns)
      setCategories(cats)
    } catch (error) {
      console.error("Failed to load transactions", error)
      toast.error("Failed to load transactions")
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, directionFilter, categoryFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSaveDescription = useCallback(
    async (id: string) => {
      const description = editingDescription.trim()
      setEditingRowId(null)
      if (!description) return
      const original = transactions
      setTransactions((prev) =>
        prev.map((t) => (t.id === id ? { ...t, description } : t))
      )
      try {
        await updateTransaction(id, { description })
        toast.success("Transaction renamed")
      } catch (error) {
        console.error("Failed to rename transaction", error)
        setTransactions(original)
        toast.error("Failed to rename transaction")
      }
    },
    [editingDescription, transactions]
  )

  const handleUpdateCategory = useCallback(
    async (id: string, categoryId: string | null) => {
      const original = transactions
      const category = categories.find((c) => c.id === categoryId)
      const existing = original.find((t) => t.id === id)
        ?.transactionCategorization

      setTransactions((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                transactionCategorization: category
                  ? { id: existing?.id ?? "pending", category }
                  : null,
              }
            : t
        )
      )

      try {
        await updateTransaction(id, { categoryId })
        toast.success(category ? "Category updated" : "Category removed")
      } catch (error) {
        console.error("Failed to update category", error)
        setTransactions(original)
        toast.error("Failed to update category")
      }
    },
    [transactions, categories]
  )

  const handleUpdateGroupCategory = useCallback(
    async (groupId: string, categoryId: string | null) => {
      try {
        await updateGroup(groupId, { categoryId })
        toast.success("Group category updated")
        await loadData()
      } catch (error) {
        console.error("Failed to update group", error)
        toast.error("Failed to update group")
      }
    },
    [loadData]
  )

  const handleUngroup = useCallback(
    async (groupId: string) => {
      try {
        await deleteGroup(groupId)
        toast.success("Ungrouped")
        await loadData()
      } catch (error) {
        console.error("Failed to ungroup", error)
        toast.error("Failed to ungroup")
      }
    },
    [loadData]
  )

  const handleCreateGroup = useCallback(
    async (group: GroupCreate) => {
      try {
        await createGroup(group)
        toast.success("Grouped")
        setGroupCandidates(null)
        clearSelection()
        await loadData()
      } catch (error) {
        console.error("Failed to group", error)
        toast.error("Failed to group transactions")
      }
    },
    [loadData, clearSelection]
  )

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const amount = Math.abs(t.amount)
      if (minAmount && amount < parseFloat(minAmount)) return false
      if (maxAmount && amount > parseFloat(maxAmount)) return false
      return true
    })
  }, [transactions, minAmount, maxAmount])

  const columns = useMemo(() => getColumns(), [])

  const tableMeta: TransactionsTableMeta = useMemo(
    () => ({
      editingRowId,
      editingDescription,
      categories,
      setEditingRowId,
      setEditingDescription,
      saveDescription: handleSaveDescription,
      updateCategory: handleUpdateCategory,
      updateGroupCategory: handleUpdateGroupCategory,
      ungroup: handleUngroup,
    }),
    [
      editingRowId,
      editingDescription,
      categories,
      handleSaveDescription,
      handleUpdateCategory,
      handleUpdateGroupCategory,
      handleUngroup,
    ]
  )

  if (loading && transactions.length === 0) {
    return <TransactionsPageSkeleton />
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-foreground">
          Transactions
        </h2>
        <p className="text-muted-foreground">
          Categorize and rename transactions. Select several to group them
          (e.g. a dinner and the Bizums paying it back).
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>
            Narrow down transactions by date range and direction
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>End Date</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Min Amount</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Max Amount</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Direction</Label>
              <Select
                value={directionFilter}
                onValueChange={(val) =>
                  setDirectionFilter(val as TransactionDirection | "all")
                }
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="in">Money in</SelectItem>
                  <SelectItem value="out">Money out</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select
                value={categoryFilter}
                onValueChange={setCategoryFilter}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={loadData} disabled={loading}>
              {loading ? "Loading..." : "Refresh"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Data Table */}
      <Card>
        <CardContent className="pt-6">
          <DataTable
            columns={columns}
            data={filteredTransactions}
            filterColumn="description"
            filterPlaceholder="Search descriptions..."
            meta={tableMeta}
            getRowId={(row) => row.id}
            selectionActions={(selected, clear) => (
              <Button
                size="sm"
                disabled={selected.length < 2}
                onClick={() => {
                  setClearSelection(() => clear)
                  setGroupCandidates(selected)
                }}
              >
                <Link2 className="mr-2 h-4 w-4" />
                Group {selected.length}
              </Button>
            )}
          />
        </CardContent>
      </Card>

      <GroupDialog
        open={groupCandidates !== null}
        transactions={groupCandidates ?? []}
        categories={categories}
        onOpenChange={(open) => !open && setGroupCandidates(null)}
        onSubmit={handleCreateGroup}
      />
    </div>
  )
}
