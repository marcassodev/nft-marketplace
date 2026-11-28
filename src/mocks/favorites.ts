import { delay, http, HttpResponse } from 'msw'
import type { FavoritesResponse } from '../kurio/favorites-api'
import { fixtures } from './catalog'
import { getSessionUser } from './session'

const failKey = 'kurio.mock.fail-next-favorite'
const keyFor = (owner: string) => 'kurio.demo.favorites.' + owner
const error = (code: string, status: number) => HttpResponse.json({ code }, { status })

function readFavorites(email: string): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(keyFor(email)) || '[]')
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

async function editFavorite(request: Request, id: string, selected: boolean) {
  if (!getSessionUser(request)) return error('SESSION_REQUIRED', 401)
  if (!fixtures.some((item) => item.id === id)) return error('NFT_NOT_FOUND', 404)
  const fail = sessionStorage.getItem(failKey)
  if (fail) {
    sessionStorage.removeItem(failKey)
    await delay(350)
    return error('FAVORITES_UNAVAILABLE', 503)
  }
  const update = () => {
    const user = getSessionUser(request)
    if (!user) return error('SESSION_REQUIRED', 401)
    const current = readFavorites(user.email)
    const ids = selected ? [...new Set([...current, id])] : current.filter((item) => item !== id)
    localStorage.setItem(keyFor(user.email), JSON.stringify(ids))
    return HttpResponse.json<FavoritesResponse>({ ids })
  }
  return navigator.locks ? navigator.locks.request('kurio.mock.favorites', update) : update()
}

export const favoriteHandlers = [
  http.get('/api/favorites', ({ request }) => {
    const user = getSessionUser(request)
    return user ? HttpResponse.json<FavoritesResponse>({ ids: readFavorites(user.email) }) : error('SESSION_REQUIRED', 401)
  }),
  http.put('/api/favorites/:id', ({ request, params }) => editFavorite(request, String(params.id), true)),
  http.delete('/api/favorites/:id', ({ request, params }) => editFavorite(request, String(params.id), false)),
  http.post('/api/mock/favorites/fail-next', () => {
    sessionStorage.setItem(failKey, 'true')
    return new HttpResponse(null, { status: 204 })
  }),
]
