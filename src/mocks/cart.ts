import { http, HttpResponse } from 'msw'
import { mergeItems } from '../cart/merge'
import { accountKey, cartItem, itemKey, readCart, updateCart, writeCart } from '../cart/storage'
import type { CartItem } from '../cart/storage'
import type { CartQuantity, CartResponse } from '../cart/cart-contract'
import { currentCatalog } from './catalog'
import { currentOrder, orderKey } from './order-store'
import type { StoredOrder } from './order-store'
import { getSessionUser } from './session'

const mergeFailureKey = 'kurio.mock.fail-next-cart-merge'
const error = (code: string, status: number, available?: number) => HttpResponse.json({ code, available }, { status })
const invalidSession = (request: Request) => request.headers.has('Authorization') && !getSessionUser(request)
const cartResponse = (items: CartItem[], version: number) => HttpResponse.json<CartResponse>({ items, version })

function readFor(request: Request) {
  const user = getSessionUser(request)
  const cart = readCart()
  const owner = user ? accountKey(user.email) : null
  return { cart, user, owner, items: owner ? cart.accounts[owner] ?? [] : cart.visitor }
}

function editLine(request: Request, line: Partial<CartQuantity>, operation: 'add' | 'quantity' | 'remove') {
  return updateCart(() => {
    if (invalidSession(request)) return error('SESSION_REQUIRED', 401)
    if (typeof line.nftId !== 'string' || typeof line.editionId !== 'string') return error('INVALID_CART_LINE', 400)
    const { cart, owner, items } = readFor(request)
    const key = itemKey({ nftId: line.nftId, editionId: line.editionId })
    const index = items.findIndex((item) => itemKey(item) === key)
    const next = [...items]
    if (operation === 'remove') {
      if (index === -1) return cartResponse(items, cart.version)
      next.splice(index, 1)
    } else {
      if (typeof line.quantity !== 'number' || !Number.isSafeInteger(line.quantity) || line.quantity < 1) {
        return error('INVALID_CART_LINE', 400)
      }
      if (operation === 'quantity' && index === -1) return error('CART_LINE_NOT_FOUND', 404)
      const nft = currentCatalog().find((item) => item.id === line.nftId)
      const edition = nft?.editions.find((item) => item.id === line.editionId)
      if (!nft || !edition) return error('CART_LINE_NOT_FOUND', 404)
      const quantity = line.quantity + (operation === 'add' && index !== -1 ? items[index].quantity : 0)
      if (quantity > edition.available) return error('AVAILABILITY_CONFLICT', 409, edition.available)
      const item = cartItem(nft, edition, quantity)
      if (index === -1) next.push(item)
      else next[index] = item
    }
    if (owner) cart.accounts[owner] = next
    else cart.visitor = next
    cart.version++
    writeCart(cart)
    return cartResponse(next, cart.version)
  })
}

export const cartHandlers = [
  http.get('/api/cart', ({ request }) => {
    if (invalidSession(request)) return error('SESSION_REQUIRED', 401)
    const { cart, items } = readFor(request)
    return cartResponse(items, cart.version)
  }),
  http.post('/api/cart/merge', ({ request }) => updateCart(() => {
    const { cart, owner, items } = readFor(request)
    if (!owner) return error('SESSION_REQUIRED', 401)
    if (!cart.visitor.length) return cartResponse(items, cart.version)
    if (sessionStorage.getItem(mergeFailureKey)) {
      return error('CART_MERGE_UNAVAILABLE', 503)
    }
    const catalog = new Map(currentCatalog().map((nft) => [nft.id, nft]))
    const merged = mergeItems(items, cart.visitor, catalog)
    cart.accounts[owner] = merged
    cart.visitor = []
    cart.version++
    writeCart(cart)
    return cartResponse(merged, cart.version)
  })),
  http.post('/api/cart/items', async ({ request }) => {
    const line = await request.json().catch(() => null) as Partial<CartQuantity> | null
    return editLine(request, line ?? {}, 'add')
  }),
  http.patch('/api/cart/items/:nftId/:editionId', async ({ request, params }) => {
    const body = await request.json().catch(() => null) as Partial<CartQuantity> | null
    return editLine(request, { nftId: String(params.nftId), editionId: String(params.editionId), quantity: body?.quantity }, 'quantity')
  }),
  http.delete('/api/cart/items/:nftId/:editionId', ({ request, params }) =>
    editLine(request, { nftId: String(params.nftId), editionId: String(params.editionId) }, 'remove')),
  http.post('/api/cart/purchases', async ({ request }) => {
    const body = await request.json().catch(() => null) as { orderId?: unknown } | null
    return updateCart(() => {
      const { cart, user, owner, items } = readFor(request)
      if (!user || !owner) return error('SESSION_REQUIRED', 401)
      const id = body?.orderId
      if (typeof id !== 'string' || !id.startsWith('kurio-demo-')) return error('INVALID_ORDER', 400)
      const stored = localStorage.getItem(orderKey(user.email, id.slice('kurio-demo-'.length)))
      if (!stored) return error('ORDER_NOT_FOUND', 404)
      const order = currentOrder(JSON.parse(stored) as StoredOrder)
      if (order.status !== 'confirmed') return error('ORDER_NOT_CONFIRMED', 409)
      const marker = JSON.stringify([owner, id])
      if (cart.appliedOrders.includes(marker)) return cartResponse(items, cart.version)
      const purchased = new Map(order.items.map((item) => [itemKey(item), item.quantity]))
      const remaining = items.flatMap((item) => {
        const quantity = item.quantity - (purchased.get(itemKey(item)) ?? 0)
        return quantity > 0 ? [{ ...item, quantity }] : []
      })
      cart.accounts[owner] = remaining
      cart.appliedOrders.push(marker)
      cart.version++
      writeCart(cart)
      return cartResponse(remaining, cart.version)
    })
  }),
  http.post('/api/mock/cart/fail-merge', () => {
    sessionStorage.setItem(mergeFailureKey, 'true')
    return new HttpResponse(null, { status: 204 })
  }),
  http.delete('/api/mock/cart/fail-merge', () => {
    sessionStorage.removeItem(mergeFailureKey)
    return new HttpResponse(null, { status: 204 })
  }),
]
