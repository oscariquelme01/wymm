import { http, HttpResponse } from 'msw'
import { env } from '@shared/config'
import * as fixtures from '../fixtures/api'
import * as activity from '../fixtures/activity'
import * as catchUp from '../fixtures/catch-up'

// The API as the app sees it in a test. Override per test with `server.use(...)`.

export const api = (path: string) => `${env.apiBaseUrl}${path}`

/** A VAPID-shaped public key (65 bytes, base64url) for `GET /push/public-key`. */
export const pushPublicKey = btoa(String.fromCharCode(4, ...Array.from({ length: 64 }, (_, index) => index + 1))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export const handlers = [
  http.get(api('/accounts'), () => HttpResponse.json(fixtures.accounts)),
  http.patch(api('/accounts/:id'), async ({ params, request }) => {
    const account = fixtures.accounts.find((entry) => entry.id === params.id)
    const { role } = await request.json() as { role: string | null }
    return account ? HttpResponse.json({ ...account, role }) : HttpResponse.json({ message: 'Not found' }, { status: 404 })
  }),
  http.get(api('/banking/list-banks'), ({ request }) =>
    HttpResponse.json(fixtures.banksByCountry[new URL(request.url).searchParams.get('country') ?? ''] ?? [])),
  http.post(api('/auth/connect-account'), () => HttpResponse.json({ url: 'https://bank.example/consent?ref=abc' })),
  http.get(api('/catch-up/count'), () => HttpResponse.json({ count: 10 })),
  http.get(api('/categories'), () => HttpResponse.json(fixtures.categories)),
  http.post(api('/categories'), async ({ request }) => {
    const { name, parentId } = await request.json() as { name: string; parentId: string }
    const parent = fixtures.categories.find((category) => category.id === parentId)
    return parent
      ? HttpResponse.json({ id: 'c-new', name, parentId, kind: parent.kind, isSystem: false, systemKey: null })
      : HttpResponse.json({ message: 'Parent category not found' }, { status: 404 })
  }),
  http.patch(api('/categories/:id'), async ({ params, request }) => {
    const category = fixtures.categories.find((entry) => entry.id === params.id)
    const { name } = await request.json() as { name: string }
    return category ? HttpResponse.json({ ...category, name }) : HttpResponse.json({ message: 'Category not found' }, { status: 404 })
  }),
  http.delete(api('/categories/:id'), () => new HttpResponse(null, { status: 204 })),
  http.get(api('/analytics/summary'), () => HttpResponse.json(fixtures.summary)),
  http.get(api('/analytics/timeseries'), ({ request }) => {
    const interval = new URL(request.url).searchParams.get('interval')
    return HttpResponse.json(interval === 'year' ? fixtures.yearlyTimeseries : fixtures.monthlyTimeseries)
  }),
  http.get(api('/catch-up'), () => HttpResponse.json({ items: catchUp.catchUpItems })),
  http.get(api('/catch-up/:id/payback-candidates'), ({ request }) => {
    const q = (new URL(request.url).searchParams.get('q') ?? '').toLowerCase()
    return HttpResponse.json(catchUp.paybackCandidates.filter((candidate) => candidate.name.toLowerCase().includes(q)))
  }),
  http.post(api('/catch-up/:id/resolve'), () => HttpResponse.json({ left: catchUp.catchUpItems.length - 1 })),
  http.get(api('/push/public-key'), () => HttpResponse.json({ publicKey: pushPublicKey })),
  http.post(api('/push/subscriptions'), () => new HttpResponse(null, { status: 204 })),
  http.delete(api('/push/subscriptions'), () => new HttpResponse(null, { status: 204 })),
  http.post(api('/push/test'), () => new HttpResponse(null, { status: 204 })),
  http.get(api('/treasury'), () => HttpResponse.json(catchUp.treasury)),
  http.get(api('/treasury/entries'), () => HttpResponse.json({ items: [], hasMore: false })),
  http.post(api('/treasury/adjustments'), () => HttpResponse.json(catchUp.treasury)),
  http.get(api('/activity'), ({ request }) =>
    HttpResponse.json({ items: activity.answerActivity(activity.decemberActivity, new URL(request.url).searchParams) })),
  http.get(api('/activity/:id'), ({ params }) => {
    const item = activity.decemberActivity.find((entry) => entry.id === params.id)
    return item ? HttpResponse.json(item) : HttpResponse.json({ message: 'That transaction can’t be found.' }, { status: 404 })
  }),
  http.patch(api('/transactions/:id'), () => new HttpResponse(null, { status: 200 })),
  http.patch(api('/groups/:id'), () => new HttpResponse(null, { status: 200 })),
  http.delete(api('/groups/:id'), () => new HttpResponse(null, { status: 204 })),
  http.post(api('/catch-up/:id/undo'), () => HttpResponse.json({ left: catchUp.catchUpItems.length })),
]
