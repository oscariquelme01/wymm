import { cn } from '@shared/lib/cn'

/** An outlined chip (`All accounts ▾`): 40 high on phone and tablet, 32 on desktop. */
export const chipClassName = cn(
  'inline-flex h-10 flex-none items-center gap-1.5 rounded-md border border-border-control pr-2.5 pl-3 text-sm leading-5 font-medium whitespace-nowrap',
  'xl:h-8 xl:rounded-sm xl:text-[13px]',
)
