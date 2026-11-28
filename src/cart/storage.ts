import type { Edition, Nft } from '../catalog/contracts'

export const cartStorageKey = 'nft-marketplace.cart.v1'

export interface CartItem {
  nftId: string
  editionId: string
  name: string
  edition: string
  price: string
  quantity: number
}

interface CartStorage {
  visitor: CartItem[]
  accounts: Record<string, CartItem[]>
  appliedOrders: string[]
  version: number
}

export function accountKey(id: string) {
  return 'account:' + id
}

export function itemKey(item: Pick<CartItem, 'nftId' | 'editionId'>) {
  return JSON.stringify([item.nftId, item.editionId])
}

export function cartItem(nft: Nft, edition: Edition, quantity: number): CartItem {
  return { nftId: nft.id, editionId: edition.id, name: nft.name, edition: edition.label, price: edition.price, quantity }
}

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<CartItem>
  return typeof item.nftId === 'string' && typeof item.editionId === 'string' &&
    typeof item.name === 'string' && typeof item.edition === 'string' &&
    typeof item.price === 'string' && /^\d+(\.\d+)?$/.test(item.price) &&
    typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) && item.quantity > 0
}

export function readCart(): CartStorage {
  const empty: CartStorage = { visitor: [], accounts: {}, appliedOrders: [], version: 0 }
  const raw = localStorage.getItem(cartStorageKey)
  if (!raw) return empty
  try {
    const cart = JSON.parse(raw)
    if (Array.isArray(cart)) return { ...empty, visitor: cart.filter(isCartItem) }
    if (!cart || typeof cart !== 'object') return empty
    const accounts: Record<string, CartItem[]> = {}
    if (cart.accounts && typeof cart.accounts === 'object') {
      for (const [key, items] of Object.entries(cart.accounts)) {
        if (key.startsWith('account:') && Array.isArray(items)) accounts[key] = items.filter(isCartItem)
      }
    }
    const appliedOrders = Array.isArray(cart.appliedOrders) ? cart.appliedOrders.filter((id: unknown) => typeof id === 'string') : []
    return { visitor: Array.isArray(cart.visitor) ? cart.visitor.filter(isCartItem) : [], accounts, appliedOrders,
      version: Number.isSafeInteger(cart.version) ? cart.version : 0 }
  } catch {
    return empty
  }
}

export function writeCart(cart: CartStorage) {
  localStorage.setItem(cartStorageKey, JSON.stringify(cart))
}

export async function updateCart<T>(update: () => T): Promise<T> {
  return navigator.locks ? navigator.locks.request(cartStorageKey, update) : update()
}
