import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import { cn } from '@shared/lib/cn'

const sizesItself = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')

function fit(field: HTMLTextAreaElement | null) {
  if (!field) return
  field.style.height = 'auto'
  field.style.height = `${field.scrollHeight}px`
}

type TitleFieldProps = {
  value: string
  onChange: (value: string) => void
  /** Enter, e.g. to confirm. Return `true` to keep focus; otherwise (and by default) the field blurs. */
  onEnter?: () => boolean
  onBlur?: () => void
  placeholder?: string
  /** Size overrides: 24/30px by default. */
  className?: string
}

/**
 * A name, edited in place and styled as a heading. One line of text that wraps onto as many lines
 * as it needs: Enter doesn't break the line, and pasted line breaks become spaces.
 */
export function TitleField({ value, onChange, onEnter, onBlur, placeholder = 'Name it', className }: TitleFieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  // Browsers with `field-sizing: content` grow the field themselves. Elsewhere, measure it: after
  // each change, once the web font has loaded, and whenever its width (so its wrapping) changes.
  useLayoutEffect(() => {
    if (!sizesItself) fit(ref.current)
  }, [value])

  useEffect(() => {
    const field = ref.current
    if (sizesItself || !field) return
    let cancelled = false
    void document.fonts?.ready.then(() => !cancelled && fit(field))
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit(field))
    observer?.observe(field)
    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const field = event.currentTarget
    if (!onEnter?.()) field.blur()
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label="Name"
      autoComplete="off"
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      className={cn(
        '-mx-1 min-w-0 flex-1 resize-none overflow-hidden rounded-sm border-b border-transparent bg-transparent px-1 [field-sizing:content]',
        'text-[24px] leading-8 font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] outline-none md:text-[30px] md:leading-10',
        'placeholder:text-muted-foreground hover:border-border-input focus:border-foreground',
        className,
      )}
    />
  )
}
