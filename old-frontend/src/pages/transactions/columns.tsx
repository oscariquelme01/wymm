/* eslint-disable react-refresh/only-export-components */
import type { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import {
  ArrowUpDown,
  MoreHorizontal,
  Pencil,
  Check,
  X,
  Check as CheckIcon,
  Link2,
  Unlink,
} from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { cn, formatCurrency } from "@/lib/utils"
import type { Category, Transaction } from "@/types"

// Type for the table meta we pass down
export interface TransactionsTableMeta {
  editingRowId: string | null
  editingDescription: string
  categories: Category[]
  setEditingRowId: (id: string | null) => void
  setEditingDescription: (description: string) => void
  saveDescription: (id: string) => void
  /** null = uncategorized */
  updateCategory: (id: string, categoryId: string | null) => void
  /** Grouped rows follow their group's category */
  updateGroupCategory: (groupId: string, categoryId: string | null) => void
  ungroup: (groupId: string) => void
}

/** "Food & Dining › Restaurants" */
export function categoryPath(categories: Category[], id: string | null): string {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const names: string[] = []
  let current = id ? byId.get(id) : undefined
  while (current && names.length < 10) {
    names.unshift(current.name)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return names.join(" › ")
}

function DescriptionCell({
  row,
  meta,
}: {
  row: Transaction
  meta: TransactionsTableMeta
}) {
  if (meta.editingRowId === row.id) {
    return (
      <div className="flex items-center gap-1">
        <Input
          value={meta.editingDescription}
          onChange={(e) => meta.setEditingDescription(e.target.value)}
          className="h-8 w-full"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") meta.saveDescription(row.id)
            if (e.key === "Escape") meta.setEditingRowId(null)
          }}
        />
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => meta.saveDescription(row.id)}
          className="text-emerald-600 hover:text-emerald-700"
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
  return (
    <div className="space-y-1">
      <div>{row.description}</div>
      {row.group && (
        <Badge variant="secondary" className="gap-1 font-normal">
          <Link2 className="h-3 w-3" />
          {row.group.source === "transfer"
            ? "Transfer"
            : (row.group.name ?? "Group")}
          {row.group.anchorTransactionId === row.id && " · main"}
        </Badge>
      )}
    </div>
  )
}

// Category cell: click to change, autosaves
function CategoryCell({
  row,
  meta,
}: {
  row: Transaction
  meta: TransactionsTableMeta
}) {
  const [open, setOpen] = useState(false)
  const group = row.group
  // While grouped, the group's category is the one that counts.
  const currentId = group
    ? group.categoryId
    : (row.transactionCategorization?.category?.id ?? null)
  const currentName = currentId ? categoryPath(meta.categories, currentId) : null

  const choose = (categoryId: string | null) => {
    if (categoryId !== currentId) {
      if (group) meta.updateGroupCategory(group.id, categoryId)
      else meta.updateCategory(row.id, categoryId)
    }
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-accent/50"
          title={group ? "Category of the whole group" : undefined}
        >
          {currentName ? (
            <Badge variant="outline">
              {currentName}
              {group && <Link2 className="ml-1 h-3 w-3" />}
            </Badge>
          ) : (
            <span className="text-amber-600 dark:text-amber-400">
              Unreviewed
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search category..." />
          <CommandList>
            <CommandEmpty>No category found.</CommandEmpty>
            <CommandGroup>
              {meta.categories.map((category) => {
                const path = categoryPath(meta.categories, category.id)
                return (
                  <CommandItem
                    key={category.id}
                    value={path}
                    onSelect={() => choose(category.id)}
                  >
                    <CheckIcon
                      className={cn(
                        "mr-2 h-4 w-4",
                        category.id === currentId ? "opacity-100" : "opacity-0"
                      )}
                    />
                    {path}
                  </CommandItem>
                )
              })}
              {currentId && (
                <CommandItem value="__uncategorize" onSelect={() => choose(null)}>
                  <X className="mr-2 h-4 w-4" />
                  Remove category
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function RowActions({
  row,
  meta,
}: {
  row: Transaction
  meta: TransactionsTableMeta
}) {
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
            meta.setEditingDescription(row.description)
          }}
        >
          <Pencil className="mr-2 h-4 w-4" />
          Rename
        </DropdownMenuItem>
        {row.group && (
          <DropdownMenuItem onClick={() => meta.ungroup(row.group!.id)}>
            <Unlink className="mr-2 h-4 w-4" />
            Ungroup
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Column sort header helper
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

export function getColumns(): ColumnDef<Transaction>[] {
  return [
    {
      id: "select",
      enableHiding: false,
      enableSorting: false,
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label="Select page"
          className="h-4 w-4 accent-primary"
          checked={table.getIsAllPageRowsSelected()}
          onChange={(e) => table.toggleAllPageRowsSelected(e.target.checked)}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label="Select row"
          className="h-4 w-4 accent-primary"
          checked={row.getIsSelected()}
          onChange={(e) => row.toggleSelected(e.target.checked)}
        />
      ),
    },
    {
      accessorKey: "date",
      header: ({ column }) => <SortableHeader column={column} label="Date" />,
      cell: ({ row }) => format(new Date(row.original.date), "MMM dd, yyyy"),
      sortingFn: "datetime",
    },
    {
      accessorKey: "description",
      header: ({ column }) => (
        <SortableHeader column={column} label="Description" />
      ),
      cell: ({ row, table }) => (
        <DescriptionCell
          row={row.original}
          meta={table.options.meta as TransactionsTableMeta}
        />
      ),
    },
    {
      id: "account",
      accessorFn: (row) => row.account.name,
      header: ({ column }) => (
        <SortableHeader column={column} label="Account" />
      ),
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.account.name}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.account.institution}
          </div>
        </div>
      ),
    },
    {
      id: "category",
      accessorFn: (row) => row.transactionCategorization?.category?.name ?? "",
      header: ({ column }) => (
        <SortableHeader column={column} label="Category" />
      ),
      cell: ({ row, table }) => (
        <CategoryCell
          row={row.original}
          meta={table.options.meta as TransactionsTableMeta}
        />
      ),
    },
    {
      accessorKey: "amount",
      header: ({ column }) => (
        <div className="text-right">
          <SortableHeader column={column} label="Amount" />
        </div>
      ),
      cell: ({ row }) => {
        const amount = row.original.amount
        return (
          <div
            className={cn(
              "text-right font-medium",
              amount > 0 ? "text-emerald-600" : "text-red-600 dark:text-red-400"
            )}
          >
            {amount > 0 ? "+" : "-"}
            {formatCurrency(Math.abs(amount), row.original.currency)}
          </div>
        )
      },
      sortingFn: "basic",
    },
    {
      id: "actions",
      enableHiding: false,
      cell: ({ row, table }) => (
        <RowActions
          row={row.original}
          meta={table.options.meta as TransactionsTableMeta}
        />
      ),
    },
  ]
}
