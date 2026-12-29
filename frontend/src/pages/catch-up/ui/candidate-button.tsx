import { cn } from '@shared/lib/cn'

type CandidateButtonProps = {
  name: string
  /** `6 Dec, 1 payback so far`. */
  info: string
  amount: string
  onClick: () => void
  /** Picked: a mint border; Confirm files it. */
  selected?: boolean
  disabled?: boolean
}

/** One of a few things to link to (an expense to pay back). Tapping picks it, again unpicks it. */
export function CandidateButton({ name, info, amount, onClick, selected = false, disabled }: CandidateButtonProps) {
  return (
    <button
      type="button"
      aria-label={`${name}, ${info}, ${amount}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        'flex flex-col gap-1 rounded-md border bg-background px-3 text-left font-medium hover:border-foreground disabled:opacity-40',
        'min-h-[50px] py-[5px]',
        selected ? 'border-positive' : 'border-border-input',
      )}
    >
      <span className="flex w-full items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{name}</span>
          <span className="text-[13px] leading-[18px] font-normal text-muted-foreground">{info}</span>
        </span>
        <span className="flex-none">{amount}</span>
      </span>
    </button>
  )
}
