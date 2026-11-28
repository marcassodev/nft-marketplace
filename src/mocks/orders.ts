import { delay, http, HttpResponse } from 'msw'
import { cartItem } from '../cart/storage'
import type { Order, OrderRequest } from '../kurio/order-contract'
import { fixtures } from './catalog'
import { buildQuote } from './quotes'
import { currentOrder, orderKey } from './order-store'
import type { StoredOrder } from './order-store'

const error = (code: string, status: number) => HttpResponse.json({ code }, { status })
function sessionOwner() {
  try {
    const email: unknown = JSON.parse(sessionStorage.getItem('kurio.demo.session') || 'null')
    return typeof email === 'string' && localStorage.getItem('kurio.demo.account.' + email) ? email : null
  } catch {
    return null
  }
}

export const orderHandlers = [
  http.post('/api/orders', async ({ request }) => {
    const body = await request.json().catch(() => null) as Partial<OrderRequest> | null
    const owner = sessionOwner()
    if (!owner) return error('SESSION_REQUIRED', 401)
    const key = request.headers.get('Idempotency-Key')
    if (!key || !/^[a-z0-9-]{1,100}$/i.test(key) || typeof body?.provider !== 'string' ||
        !['WalletConnect', 'MetaMask', 'Coinbase Wallet'].includes(body.provider) || !body.reviewedQuote) {
      return error('INVALID_ORDER', 400)
    }
    const { reviewedQuote, provider } = body
    const fingerprint = JSON.stringify({ reviewedQuote, provider })
    const storageKey = orderKey(owner, key)
    const scenario = request.headers.get('X-Kurio-Order-Scenario')
    const result = await navigator.locks.request('kurio.mock.orders', () => {
      const existing = localStorage.getItem(storageKey)
      if (existing) {
        const stored = JSON.parse(existing) as StoredOrder
        return stored.fingerprint === fingerprint ? { order: currentOrder(stored) } : { code: 'IDEMPOTENCY_CONFLICT', status: 409 }
      }
      const fresh = buildQuote({ items: reviewedQuote.items, coupon: reviewedQuote.coupon ?? undefined })
      if (!('quote' in fresh)) return fresh
      if (!fresh.quote.items.length) return { code: 'INVALID_ORDER', status: 400 }
      if (JSON.stringify(fresh.quote) !== JSON.stringify(reviewedQuote)) return { code: 'QUOTE_CHANGED', status: 409 }
      const order: Order = {
        id: 'kurio-demo-' + key,
        status: 'pending',
        provider,
        quote: fresh.quote,
        date: new Date().toISOString(),
        items: fresh.quote.items.map((line) => {
          const nft = fixtures.find(({ id }) => id === line.nftId)!
          const edition = nft.editions.find(({ id }) => id === line.editionId)!
          return cartItem(nft, edition, line.quantity)
        }),
      }
      const stored: StoredOrder = {
        order, fingerprint,
        settlesAt: Date.now() + (scenario === 'lost-response' ? 4200 : 800),
        outcome: scenario === 'declined' ? 'declined' : 'confirmed',
      }
      localStorage.setItem(storageKey, JSON.stringify(stored))
      return { order, created: true }
    })
    if ('code' in result && result.code !== undefined) return error(result.code, result.status)
    if (result.created && scenario === 'lost-response') {
      await delay(6000)
      return HttpResponse.error()
    }
    return HttpResponse.json(result.order, { status: result.created ? 201 : 200 })
  }),
  http.get('/api/orders/:key', ({ params }) => {
    const owner = sessionOwner()
    if (!owner) return error('SESSION_REQUIRED', 401)
    const raw = localStorage.getItem(orderKey(owner, String(params.key)))
    return raw ? HttpResponse.json(currentOrder(JSON.parse(raw) as StoredOrder)) : error('ORDER_NOT_FOUND', 404)
  }),
]
