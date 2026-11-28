import { createContext, useContext } from 'react'
import type { Edition, Nft } from '../catalog/contracts'
import type { Order } from '../orders/contracts'
import type { CartItem } from './storage'

export const CartContext = createContext<{
  items: CartItem[]
  add: (nft: Nft, edition: Edition, quantity: number) => Promise<string | null>
  setQuantity: (item: CartItem, quantity: number) => Promise<string | null>
  consumeOrder: (order: Order) => Promise<string | null>
  remove: (key: string) => void
  error: string
  ready: boolean
  retry: () => void
} | null>(null)

export function useCart() {
  const cart = useContext(CartContext)
  if (!cart) throw new Error('CartProvider is required')
  return cart
}
