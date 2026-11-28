import axios from 'axios'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Edition, Nft } from '../catalog/contracts'
import { nftQuery } from '../catalog/queries'
import { CartContext } from './context'
import { mergeVisitorCart } from './merge'
import { accountKey, cartItem, cartStorageKey, itemKey, readCart, updateCart, writeCart } from './storage'
import type { CartItem } from './storage'

export function CartProvider({ children, userId }: { children: ReactNode; userId?: string }) {
  const owner = userId === undefined ? null : accountKey(userId)
  return <ScopedCart key={owner ?? 'visitor'} owner={owner}>{children}</ScopedCart>
}

function ScopedCart({ children, owner }: { children: ReactNode; owner: string | null }) {
  const queryClient = useQueryClient()
  const [items, setItems] = useState(() => {
    try { return readCart().visitor } catch { return [] }
  })
  const [mergeStatus, setMergeStatus] = useState<'pending' | 'ready' | 'error'>(owner ? 'pending' : 'ready')
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const ready = mergeStatus === 'ready'

  useEffect(() => {
    if (owner === null) return
    let active = true

    async function getNft(id: string) {
      try {
        return await queryClient.fetchQuery({ ...nftQuery(id), staleTime: 0 })
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) return null
        throw error
      }
    }

    void mergeVisitorCart(owner, getNft, () => active).then((merged) => {
      if (!active || merged === null) return
      setItems(merged)
      setMergeStatus('ready')
    }).catch(() => {
      if (active) setMergeStatus('error')
    })
    return () => { active = false }
  }, [attempt, owner, queryClient])

  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key !== cartStorageKey && event.key !== null) return
      try {
        const stored = readCart()
        setItems(owner === null ? stored.visitor : stored.accounts[owner] ?? [])
      } catch {
        setError('Could not read the cart.')
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [owner])

  async function update(change: (current: CartItem[]) => CartItem[] | string, orderId?: string) {
    if (!ready) return 'The cart is not ready yet.'
    try {
      const next = await updateCart(() => {
        const stored = readCart()
        const current = owner === null ? stored.visitor : stored.accounts[owner] ?? []
        const purchaseKey = orderId && JSON.stringify([owner, orderId])
        if (purchaseKey && stored.appliedOrders.includes(purchaseKey)) return current
        const next = change(current)
        if (typeof next === 'string') return next
        if (owner === null) stored.visitor = next
        else stored.accounts[owner] = next
        if (purchaseKey) stored.appliedOrders.push(purchaseKey)
        writeCart(stored)
        return next
      })
      if (typeof next === 'string') return next
      setItems(next)
      return null
    } catch {
      return 'Could not save the cart. Try again.'
    }
  }

  async function add(nft: Nft, edition: Edition, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return 'Enter a whole quantity of at least 1.'
    return update((current) => {
      const item = cartItem(nft, edition, quantity)
      const key = itemKey(item)
      const existing = current.find((line) => itemKey(line) === key)
      item.quantity += existing?.quantity ?? 0
      if (item.quantity > edition.available) return `Apenas ${edition.available} disponíveis nesta edição.`
      return existing ? current.map((line) => itemKey(line) === key ? item : line) : [...current, item]
    })
  }

  async function setQuantity(item: CartItem, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return 'Informe uma quantidade válida.'
    try {
      const nft = await queryClient.fetchQuery(nftQuery(item.nftId))
      const edition = nft.editions.find(({ id }) => id === item.editionId)
      if (!edition || quantity > edition.available) return 'Quantidade indisponível para esta edição.'
      return update((current) => current.map((line) => itemKey(line) === itemKey(item) ? cartItem(nft, edition, quantity) : line))
    } catch {
      return 'Não foi possível consultar o estoque.'
    }
  }

  async function remove(key: string) {
    setError(await update((current) => current.filter((item) => itemKey(item) !== key)) ?? '')
  }

  function retry() {
    setMergeStatus('pending')
    setAttempt((previous) => previous + 1)
  }

  return <CartContext.Provider value={{
    items: ready ? items : [],
    add,
    setQuantity,
    applyPurchase: (orderId, purchased) => {
      const quantities = new Map(purchased.map((item) => [itemKey(item), item.quantity]))
      return update((current) => current.flatMap((item) => {
        const quantity = item.quantity - (quantities.get(itemKey(item)) ?? 0)
        return quantity > 0 ? [{ ...item, quantity }] : []
      }), orderId)
    },
    remove,
    ready,
    retry,
    error: mergeStatus === 'error' ? 'Não foi possível mesclar o carrinho de visitante.' : error,
  }}>{children}</CartContext.Provider>
}
