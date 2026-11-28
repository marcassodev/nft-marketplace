import { delay, http, HttpResponse } from 'msw'
import { cartStorageKey } from '../cart/storage'
import { resetMockRealtime } from './realtime'

const networkKey = 'kurio.mock.network'
const modes = ['slow', 'offline', 'timeout', 'bad-request', 'unavailable'] as const
type Mode = typeof modes[number]
interface NetworkScenario {
  mode: Mode
  path: string
}

function clearMockStorage(storage: Storage) {
  for (const key of Object.keys(storage)) {
    if (key.startsWith('kurio.') || key === cartStorageKey) storage.removeItem(key)
  }
}

export const controlHandlers = [
  http.post('/api/mock/reset', () => {
    clearMockStorage(localStorage)
    clearMockStorage(sessionStorage)
    resetMockRealtime()
    return new HttpResponse(null, { status: 204 })
  }),
  http.put('/api/mock/network', async ({ request }) => {
    const body = await request.json().catch(() => null) as Partial<NetworkScenario> | null
    if (!body?.mode || !modes.includes(body.mode) || typeof body.path !== 'string' ||
      !/^\/api\/(?!mock(?:\/|$))[a-z0-9/-]+$/i.test(body.path)) {
      return HttpResponse.json({ code: 'INVALID_NETWORK_SCENARIO' }, { status: 400 })
    }
    sessionStorage.setItem(networkKey, JSON.stringify(body))
    return new HttpResponse(null, { status: 204 })
  }),
  http.delete('/api/mock/network', () => {
    sessionStorage.removeItem(networkKey)
    return new HttpResponse(null, { status: 204 })
  }),
  http.all('/api/*', async ({ request }) => {
    const stored = sessionStorage.getItem(networkKey)
    if (!stored) return
    const { mode, path } = JSON.parse(stored) as NetworkScenario
    if (new URL(request.url).pathname !== path || path.startsWith('/api/mock/')) return
    switch (mode) {
      case 'slow': await delay(1200); return
      case 'offline': return HttpResponse.error()
      case 'timeout': await delay(6500); return HttpResponse.error()
      case 'bad-request': return HttpResponse.json({ code: 'MOCK_BAD_REQUEST' }, { status: 400 })
      case 'unavailable': return HttpResponse.json({ code: 'MOCK_UNAVAILABLE' }, { status: 503 })
    }
  }),
]
