import { cartItem, itemKey } from './storage'
import type { CartItem } from './storage'
import type { Nft } from '../catalog/contracts'

export function mergeItems(account: CartItem[], visitor: CartItem[], catalog: Map<string, Nft | null>): CartItem[] {
  const merged = new Map<string, CartItem>()
  for (const item of [...account, ...visitor]) {
    const nft = catalog.get(item.nftId)
    const edition = nft?.editions.find((edition) => edition.id === item.editionId)
    if (!nft || !edition || edition.available < 1) continue
    const key = itemKey(item)
    const quantity = Math.min(edition.available, item.quantity + (merged.get(key)?.quantity ?? 0))
    merged.set(key, cartItem(nft, edition, quantity))
  }
  return [...merged.values()]
}
