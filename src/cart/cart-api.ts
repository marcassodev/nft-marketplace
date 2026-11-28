import { queryOptions } from '@tanstack/react-query'
import { accountApi } from '../kurio/account-api'
import { sessionHeaders } from '../kurio/session'
import type { CartLineId, CartQuantity, CartResponse } from './cart-contract'

export type CartChange =
  | { action: 'add' | 'quantity'; line: CartQuantity }
  | { action: 'remove'; line: CartLineId }
  | { action: 'purchase'; orderId: string }

export const cartKey = (owner: string | null) => ['cart', owner] as const

export function cartQuery(owner: string | null, token: string | null) {
  return queryOptions({
    queryKey: cartKey(owner),
    queryFn: async ({ signal, client }) => {
      const config = { signal, headers: sessionHeaders(token) }
      const response = owner && !client.getQueryData(cartKey(owner))
        ? await accountApi.post<CartResponse>('/cart/merge', undefined, config)
        : await accountApi.get<CartResponse>('/cart', config)
      return response.data
    },
    staleTime: 0,
    structuralSharing: (previous, next) => {
      const current = previous as CartResponse | undefined
      const incoming = next as CartResponse
      return current && current.version > incoming.version ? current : incoming
    },
  })
}

export async function changeCart(change: CartChange, token: string | null) {
  const config = { headers: sessionHeaders(token) }
  if (change.action === 'purchase') {
    return (await accountApi.post<CartResponse>('/cart/purchases', { orderId: change.orderId }, config)).data
  }
  if (change.action === 'add') return (await accountApi.post<CartResponse>('/cart/items', change.line, config)).data
  const { nftId, editionId } = change.line
  const path = '/cart/items/' + encodeURIComponent(nftId) + '/' + encodeURIComponent(editionId)
  if (change.action === 'remove') return (await accountApi.delete<CartResponse>(path, config)).data
  return (await accountApi.patch<CartResponse>(path, change.line, config)).data
}
