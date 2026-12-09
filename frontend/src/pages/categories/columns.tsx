/* eslint-disable react-refresh/only-export-components */
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowUpDown, MoreHorizontal, Pencil, Trash2, Check, X, Lock } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Category, CategoryKind } from "@/types"
import { categoryPath } from "@/pages/transactions/columns"

export interface TreeNode {
  depth: number
  isLast: boolean
  ancestorIsLast: boolean[]
}

export interface CategoriesTableMeta {
  editingRowId: string | null
  editingData: Partial<Category> | null
  categories: Category[]
  treeNodeById: Map<string, TreeNode>
  setEditingRowId: (id: string | null) => void
  setEditingData: (data: Partial<Category> | null) => void
  saveRow: (id: string) => void
  deleteRow: (id: string) => void
}

function EditableCell({
  value,
  field,
  meta,
  rowId,
}: {
  value: string
  field: keyof Category
  meta: CategoriesTableMeta
  rowId: string
}) {
  const isEditing = meta.editingRowId === rowId

  if (!isEditing) {
    return <span>{value}</span>
  }

  const currentValue = (meta.editingData?.[field] as string) ?? value

  return (
    <Input
      type="text"
      value={currentValue}
      onChange={(e) =>
        meta.setEditingData({
          ...meta.editingData,
          [field]: e.target.value,
        })
      }
      className="h-8 w-full"
      autoFocus={field === "name"}
      onKeyDown={(e) => {
        if (e.key === "Enter") meta.saveRow(rowId)
        if (e.key === "Escape") meta.setEditingRowId(null)
      }}
    />
  )
}

function ParentSelectCell({
  value,
  meta,
  rowId,
}: {
  value: string | null
  meta: CategoriesTableMeta
  rowId: string
}) {
  const isEditing = meta.editingRowId === rowId
  const parentCategory = value
    ? meta.categories.find((c) => c.id === value)
    : null

  if (!isEditing) {
    return parentCategory ? (
      <Badge variant="secondary">{parentCategory.name}</Badge>
    ) : (
      <span className="text-muted-foreground">—</span>
    )
  }

  const currentValue =
    (meta.editingData?.parentId !== undefined
      ? meta.editingData.parentId
      : value) ?? ""

  // Exclude itself and its own subcategories (that would create a cycle)
  const descendants = new Set([rowId])
  let grew = true
  while (grew) {
    grew = false
    for (const c of meta.categories) {
      if (c.parentId && descendants.has(c.parentId) && !descendants.has(c.id)) {
        descendants.add(c.id)
        grew = true
      }
    }
  }
  const availableParents = meta.categories.filter((c) => !descendants.has(c.id))

  return (
    <Select
      value={currentValue}
      onValueChange={(val) =>
        meta.setEditingData({
          ...meta.editingData,
          parentId: val,
        })
      }
    >
      <SelectTrigger className="h-8 w-[220px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {availableParents.map((category) => (
          <SelectItem key={category.id} value={category.id}>
            {categoryPath(meta.categories, category.id)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function RowActions({
  row,
  meta,
}: {
  row: Category
  meta: CategoriesTableMeta
}) {
  const isEditing = meta.editingRowId === row.id
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  if (row.isSystem) {
    return (
      <span
        className="flex items-center gap-1 text-xs text-muted-foreground"
        title="Built-in root category: add subcategories under it instead"
      >
        <Lock className="h-3 w-3" />
        Built-in
      </span>
    )
  }

  if (isEditing) {
    return (
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => meta.saveRow(row.id)}
          className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
        >
          <Check className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => meta.setEditingRowId(null)}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  if (deleteConfirm) {
    return (
      <div className="flex items-center gap-1">
        <span className="text-xs text-destructive mr-1">
          Delete? Its transactions move to the parent
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => {
            meta.deleteRow(row.id)
            setDeleteConfirm(false)
          }}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <Check className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => setDeleteConfirm(false)}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs">
          <MoreHorizontal className="h-4 w-4" />
          <span className="sr-only">Open menu</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onClick={() => {
            meta.setEditingRowId(row.id)
            meta.setEditingData({
              name: row.name,
              parentId: row.parentId,
            })
          }}
        >
          <Pencil className="mr-2 h-4 w-4" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => setDeleteConfirm(true)}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const KIND_LABELS: Record<CategoryKind, string> = {
  expense: "Spending",
  income: "Income",
  excluded: "Not counted",
}

function KindBadge({ kind }: { kind: CategoryKind | null }) {
  if (!kind) return <span className="text-muted-foreground">—</span>
  return (
    <Badge
      variant="outline"
      className={
        kind === "income"
          ? "text-emerald-700 dark:text-emerald-400"
          : kind === "expense"
            ? "text-red-700 dark:text-red-400"
            : "text-muted-foreground"
      }
    >
      {KIND_LABELS[kind]}
    </Badge>
  )
}

function SortableHeader({
  column,
  label,
}: {
  column: {
    toggleSorting: (desc: boolean) => void
    getIsSorted: () => false | "asc" | "desc"
  }
  label: string
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-3 h-8"
      onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
    >
      {label}
      <ArrowUpDown className="ml-2 h-4 w-4" />
    </Button>
  )
}

export function getColumns(): ColumnDef<Category>[] {
  return [
    {
      accessorKey: "name",
      header: () => <span className="text-sm font-medium">Name</span>,
      enableSorting: false,
      cell: ({ row, table }) => {
        const meta = table.options.meta as CategoriesTableMeta
        const node = meta.treeNodeById.get(row.original.id)
        const depth = node?.depth ?? 0

        return (
          <div className="flex items-center">
            {depth > 0 && (
              <span
                className="select-none whitespace-pre font-mono text-muted-foreground/70"
                aria-hidden
              >
                {node!.ancestorIsLast
                  .map((last) => (last ? "   " : "│  "))
                  .join("")}
                {node!.isLast ? "└─ " : "├─ "}
              </span>
            )}
            <EditableCell
              value={row.getValue("name")}
              field="name"
              meta={meta}
              rowId={row.original.id}
            />
          </div>
        )
      },
    },
    {
      id: "parent",
      accessorFn: (row) => row.parentId,
      header: ({ column }) => (
        <SortableHeader column={column} label="Parent Category" />
      ),
      cell: ({ row, table }) => {
        const meta = table.options.meta as CategoriesTableMeta
        return (
          <ParentSelectCell
            value={row.original.parentId}
            meta={meta}
            rowId={row.original.id}
          />
        )
      },
    },
    {
      id: "kind",
      accessorFn: (row) => row.kind,
      header: ({ column }) => <SortableHeader column={column} label="Counts as" />,
      cell: ({ row }) => <KindBadge kind={row.original.kind} />,
    },
    {
      id: "actions",
      enableHiding: false,
      cell: ({ row, table }) => {
        const meta = table.options.meta as CategoriesTableMeta
        return <RowActions row={row.original} meta={meta} />
      },
    },
  ]
}
