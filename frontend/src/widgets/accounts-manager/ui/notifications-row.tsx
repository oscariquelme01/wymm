import { cn } from '@shared/lib/cn'
import { usePush, type PushStatus } from '../model/push'

const notes: Partial<Record<PushStatus, string>> = {
  'unsupported': 'Notifications aren’t supported here',
  'ios-install': 'Add WIMM to your Home Screen to get notifications',
  'denied': 'Blocked in your browser settings',
}

const buttonClass = 'flex h-9 flex-none items-center rounded-[8px] px-2.5 text-[13px] font-medium disabled:opacity-40'

/** Push notifications on this device: on, off, or why they can't be. */
export function NotificationsRow() {
  const { status, pending, error, sent, turnOn, turnOff, test } = usePush()
  const note = notes[status]

  return (
    <section aria-label="Notifications" className="flex flex-col gap-1 border-t border-border pt-2.5 text-sm">
      <div className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="mr-auto font-medium">Notifications</span>
        {note && <span className="text-[13px] text-muted-foreground">{note}</span>}
        {status === 'off' && (
          <button type="button" disabled={pending} onClick={() => void turnOn()} className={cn(buttonClass, 'border border-border-input hover:border-foreground')}>
            Turn on
          </button>
        )}
        {status === 'on' && (
          <>
            <span className="text-[13px] text-positive">On</span>
            <span aria-hidden="true" className="text-muted-foreground">·</span>
            <button type="button" disabled={pending} onClick={() => void test()} className={cn(buttonClass, 'px-1 text-muted-foreground hover:text-foreground')}>
              Send a test
            </button>
            <button type="button" disabled={pending} onClick={() => void turnOff()} className={cn(buttonClass, 'border border-border-input hover:border-foreground')}>
              Turn off
            </button>
          </>
        )}
      </div>
      <span aria-live="polite" className="text-[13px] text-muted-foreground empty:hidden">{sent ? 'Sent. It should arrive in a moment.' : ''}</span>
      {error && <p role="alert" className="m-0 text-[13px] text-critical">{error}</p>}
    </section>
  )
}
