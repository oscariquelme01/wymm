const hints = [
  { keys: ['→', 'Enter'], label: 'accept' },
  { keys: ['←'], label: 'later' },
  { keys: ['Z'], label: 'undo' },
] as const

/**
 * The deck's keys, under the card. Only where there's a mouse or trackpad (so, likely a keyboard).
 * Esc only when something is open for it to close (the category tree or the expense picker).
 */
export function ShortcutHints({ canClose }: { canClose: boolean }) {
  const shown = canClose ? [...hints, { keys: ['Esc'], label: 'close' } as const] : hints
  return (
    <ul aria-label="Keyboard shortcuts" className="m-0 hidden list-none flex-wrap justify-center gap-x-4 gap-y-2 p-0 text-[13px] leading-[18px] text-muted-foreground pointer-fine:flex">
      {shown.map(({ keys, label }) => (
        <li key={label} className="flex items-center gap-1.5">
          {keys.map((key, index) => (
            <span key={key} className="flex items-center gap-1">
              {index > 0 && <span aria-hidden="true">/</span>}
              <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border-control bg-background px-1.5 font-sans text-xs text-foreground">
                {key}
              </kbd>
            </span>
          ))}
          <span>{label}</span>
        </li>
      ))}
    </ul>
  )
}
