import type { Order } from '../kurio/order-contract'
import { itemKey } from '../cart/storage'

export interface StoredOrder {
  order: Order
  fingerprint: string
  settlesAt: number
  outcome: 'confirmed' | 'declined'
  settledPublished?: boolean
}

const prefix = 'kurio.mock.order.'
export const orderKey = (owner: string, key: string) => prefix + JSON.stringify([owner, key])

export function currentOrder(stored: StoredOrder): Order {
  return Date.now() < stored.settlesAt ? stored.order : { ...stored.order, status: stored.outcome }
}

export function reservedQuantities() {
  const quantities = new Map<string, number>()
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue
    const raw = localStorage.getItem(key)
    if (!raw) continue
    const order = currentOrder(JSON.parse(raw) as StoredOrder)
    if (order.status === 'declined') continue
    for (const item of order.items) {
      const key = itemKey(item)
      quantities.set(key, (quantities.get(key) ?? 0) + item.quantity)
    }
  }
  return quantities
}
