import { http, HttpResponse } from 'msw'
import { env } from '@shared/config'
import * as fixtures from '../fixtures/api'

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
]
