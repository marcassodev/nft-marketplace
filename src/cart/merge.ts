import { cartItem, itemKey, readCart, updateCart, writeCart } from './storage'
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

export async function mergeVisitorCart(
  owner: string,
  getNft: (id: string) => Promise<Nft | null>,
  isActive: () => boolean,
) {
  while (isActive()) {
    const { visitor, accounts } = readCart()
    const account = accounts[owner] ?? []
    if (!visitor.length) return account
    const ids = new Set([...account, ...visitor].map(({ nftId }) => nftId))
    const catalog = new Map(await Promise.all([...ids].map(async (id) => [id, await getNft(id)] as const)))
    const result = await updateCart(() => {
      if (!isActive()) return null
      const latest = readCart()
      if (JSON.stringify(latest.visitor) !== JSON.stringify(visitor) ||
          JSON.stringify(latest.accounts[owner] ?? []) !== JSON.stringify(account)) return null
      const items = mergeItems(account, visitor, catalog)
      latest.accounts[owner] = items
      latest.visitor = []
      writeCart(latest)
      return items
    })
    if (result) return result
  }
  return null
}
