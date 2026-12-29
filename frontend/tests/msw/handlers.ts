import { http, HttpResponse } from 'msw'
import { env } from '@shared/config'
import * as fixtures from '../fixtures/api'
import * as catchUp from '../fixtures/catch-up'

// The API as the app sees it in a test. Override per test with `server.use(...)`.

export const api = (path: string) => `${env.apiBaseUrl}${path}`

export const handlers = [
  http.get(api('/accounts'), () => HttpResponse.json(fixtures.accounts)),
  http.get(api('/catch-up/count'), () => HttpResponse.json({ count: 10 })),
  http.get(api('/categories'), () => HttpResponse.json(fixtures.categories)),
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
  http.post(api('/catch-up/:id/undo'), () => HttpResponse.json({ left: catchUp.catchUpItems.length })),
]
