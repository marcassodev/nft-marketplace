import axios from 'axios'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CartContext } from './context'
import { cartKey, cartQuery, changeCart } from './cart-api'
import type { CartChange } from './cart-api'
import type { CartItem } from './storage'
import type { CartResponse } from './cart-contract'
import { sessionTokens } from '../kurio/session'

export function CartProvider({ children, userId }: { children: ReactNode; userId?: string }) {
  const token = userId ? sessionTokens.get() : null
  return <ScopedCart key={token ?? 'visitor'} owner={userId ?? null} token={token}>{children}</ScopedCart>
}

function ScopedCart({ children, owner, token }: { children: ReactNode; owner: string | null; token: string | null }) {
  const client = useQueryClient()
  const key = cartKey(owner)
  const query = useQuery(cartQuery(owner, token))
  const mutation = useMutation({ mutationFn: (change: CartChange) => changeCart(change, token) })
  const [error, setError] = useState('')
  const ready = query.data !== undefined

  async function update(change: CartChange) {
    if (!ready) return 'Aguarde o carregamento do carrinho.'
    try {
      await client.cancelQueries({ queryKey: key, exact: true })
      const result = await mutation.mutateAsync(change)
      if (token === sessionTokens.get()) {
        client.setQueryData<CartResponse>(key, (current) => current && current.version > result.version ? current : result)
      }
      return null
    } catch (error) {
      if (axios.isAxiosError<{ code: string; available?: number }>(error)) {
        const data = error.response?.data
        if (data?.code === 'AVAILABILITY_CONFLICT') return 'Apenas ' + data.available + ' disponíveis nesta edição.'
        if (data?.code === 'INVALID_CART_LINE') return 'Informe uma quantidade inteira e válida.'
        if (data?.code === 'CART_LINE_NOT_FOUND') return 'Esta edição não está mais disponível no carrinho.'
      }
      if (token === sessionTokens.get()) void client.invalidateQueries({ queryKey: key, exact: true })
      return 'Não foi possível salvar o carrinho. Tente novamente.'
    }
  }

  async function remove(item: CartItem) {
    setError(await update({ action: 'remove', line: item }) ?? '')
  }

  return <CartContext.Provider value={{
    items: query.data?.items ?? [],
    add: (nft, edition, quantity) => update({ action: 'add', line: { nftId: nft.id, editionId: edition.id, quantity } }),
    setQuantity: (item, quantity) => update({ action: 'quantity', line: { nftId: item.nftId, editionId: item.editionId, quantity } }),
    applyPurchase: (orderId) => update({ action: 'purchase', orderId }),
    remove,
    ready,
    retry: () => void query.refetch(),
    error: query.isError ? (axios.isAxiosError<{ code: string }>(query.error) && query.error.response?.data.code === 'CART_MERGE_UNAVAILABLE'
      ? 'Não foi possível mesclar o carrinho de visitante.' : 'Não foi possível carregar o carrinho.') : error,
  }}>{children}</CartContext.Provider>
}
