import { useEffect, useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/utils"
import type { Category, GroupCreate, Transaction } from "@/types"
import { categoryPath } from "./columns"

const NONE = "__none"

/**
 * Groups the selected transactions (e.g. a dinner and the Bizums paying it
 * back). The group counts as one: on its main transaction's date, in its
 * category, by its total.
 */
export function GroupDialog({
  open,
  transactions,
  categories,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  transactions: Transaction[]
  categories: Category[]
  onOpenChange: (open: boolean) => void
  onSubmit: (group: GroupCreate) => Promise<void>
}) {
  const largest = useMemo(
    () =>
      [...transactions].sort(
        (a, b) => Math.abs(b.amount) - Math.abs(a.amount)
      )[0],
    [transactions]
  )
  const [name, setName] = useState("")
  const [categoryId, setCategoryId] = useState(NONE)
  const [anchorId, setAnchorId] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !largest) return
    setName(largest.description)
    setCategoryId(
      largest.group?.categoryId ??
        largest.transactionCategorization?.category?.id ??
        NONE
    )
    setAnchorId(largest.id)
  }, [open, largest])

  const total =
    Math.round(transactions.reduce((sum, t) => sum + t.amount, 0) * 100) / 100
  const alreadyGrouped = transactions.filter((t) => t.group)

  const submit = async () => {
    setSaving(true)
    try {
      await onSubmit({
        transactionIds: transactions.map((t) => t.id),
        name: name.trim() || null,
        categoryId: categoryId === NONE ? null : categoryId,
        anchorTransactionId: anchorId || null,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Group {transactions.length} transactions</DialogTitle>
          <DialogDescription>
            Total {total < 0 ? "spent" : "received"}:{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(Math.abs(total))}
            </span>
            . It counts as one, on the main transaction's date.
          </DialogDescription>
        </DialogHeader>

        {alreadyGrouped.length > 0 ? (
          <p className="text-sm text-destructive">
            {alreadyGrouped.length} of these are already in a group. Ungroup
            them first.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Unreviewed (no category)</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {categoryPath(categories, category.id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Main transaction (sets the date)</Label>
              <Select value={anchorId} onValueChange={setAnchorId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {transactions.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.date.slice(0, 10)} · {formatCurrency(t.amount)} ·{" "}
                      {t.description.slice(0, 40)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={saving || alreadyGrouped.length > 0 || transactions.length < 2}
          >
            {saving ? "Grouping..." : "Group"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
