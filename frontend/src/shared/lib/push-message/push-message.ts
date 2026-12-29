// What a push carries. No DOM here: the service worker uses it too.

export type PushMessage = { title: string; body: string; url: string }

/**
 * What a push carries (`{ title, body, url }` as JSON), read defensively: a missing title or body
 * still shows something; `url` stays on this origin.
 */
export function readPushMessage(text: string | null | undefined, origin: string): PushMessage {
  let data: Record<string, unknown> = {}
  try {
    const parsed: unknown = text ? JSON.parse(text) : {}
    if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>
  } catch {
    data = { body: text }
  }
  const string = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null)
  let url = '/'
  try {
    const target = new URL(string(data.url) ?? '/', origin)
    if (target.origin === origin) url = target.pathname + target.search + target.hash
  } catch {
    // Not a URL: home.
  }
  return { title: string(data.title) ?? 'Where is my Money', body: string(data.body) ?? '', url }
}
