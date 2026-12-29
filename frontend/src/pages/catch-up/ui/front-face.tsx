import { CategoryTreePicker, type Category } from '@entities/category'
import { ChevronRightIcon } from '@shared/ui'
import { isInflow, isPicking, proposedCategory, type Draft } from '../model/card'
import type { CatchUpItem } from '../model/catch-up.schema'
import { selectableFor } from '../model/category-options'

type FrontFaceProps = {
  item: CatchUpItem
  draft: Draft
  categories: readonly Category[]
  onChange: (patch: Partial<Draft>) => void
}

/** The LLM's category with its reasoning; the category tree when it isn't sure (or on "Change"). */
export function FrontFace({ item, draft, categories, onChange }: FrontFaceProps) {
  const proposed = proposedCategory(item, categories)

  if (!isPicking(item, draft, categories) && proposed) {
    return (
      <div className="flex flex-col gap-1">
        <p className="m-0 text-[22px] leading-7 font-semibold tracking-[-0.01em] md:text-[26px] md:leading-8">
          {proposed.category.name}
          {proposed.under && <span className="ml-2 text-[15px] font-normal tracking-normal text-muted-foreground">{proposed.under}</span>}
        </p>
        {proposed.reasoning && <p className="m-0 text-sm text-muted-foreground">{proposed.reasoning}</p>}
      </div>
    )
  }

  const low = proposed?.confidence === 'low' && !draft.changing
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {low ? <span className="text-sm font-medium text-accent">Not sure — check this</span> : <span className="font-medium">What is it?</span>}
        {!draft.changing && item.proposal?.reasoning && (
          <p className="m-0 text-sm text-muted-foreground">{proposed ? item.proposal.reasoning : `Can’t tell from the description. ${item.proposal.reasoning}`}</p>
        )}
      </div>
      {isInflow(item) && (
        <button
          type="button"
          onClick={() => onChange({ choice: { kind: 'payback' }, payback: null })}
          className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border-input bg-background px-3 py-2 text-left hover:border-foreground"
        >
          <span>
            <span className="font-medium">Payback or refund</span>
            <span className="text-muted-foreground"> — pays back an expense</span>
          </span>
          <ChevronRightIcon width={16} height={16} className="flex-none text-muted-foreground" />
        </button>
      )}
      <CategoryTreePicker
        categories={categories}
        selectable={selectableFor(isInflow(item))}
        value={draft.choice?.kind === 'category' ? draft.choice.categoryId : null}
        highlightedId={proposed?.category.id ?? null}
        onChange={(categoryId) => onChange({ choice: { kind: 'category', categoryId } })}
      />
    </div>
  )
}
