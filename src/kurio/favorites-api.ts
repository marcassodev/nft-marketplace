import { queryOptions } from '@tanstack/react-query'
import { accountApi } from './account-api'
import { sessionHeaders } from './session'

export interface FavoritesResponse { ids: string[] }
export const favoritesKey = (owner?: string) => ['favorites', owner] as const

export function favoritesQuery(owner: string | undefined, token: string | null) {
  return queryOptions({
    queryKey: favoritesKey(owner),
    enabled: Boolean(owner && token),
    queryFn: async ({ signal }) => (await accountApi.get<FavoritesResponse>('/favorites', {
      signal, headers: sessionHeaders(token),
    })).data,
  })
}

export async function changeFavorite(id: string, favorite: boolean, token: string) {
  const path = '/favorites/' + encodeURIComponent(id)
  const config = { headers: sessionHeaders(token) }
  const response = favorite
    ? await accountApi.put<FavoritesResponse>(path, undefined, config)
    : await accountApi.delete<FavoritesResponse>(path, config)
  return response.data
}
