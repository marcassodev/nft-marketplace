import { delay, http, HttpResponse } from 'msw'
import { cartItem } from '../cart/storage'
import type { Order, OrderRequest } from '../kurio/order-contract'
import { fixtures } from './catalog'
import { buildQuote } from './quotes'
import { currentOrder, orderKey } from './order-store'
import type { StoredOrder } from './order-store'
import { getSessionUser } from './session'
import { publish } from './stream-bus'
import { updateCatalogRevision } from './catalog-overrides'
import { validateCollector, walletProviders } from '../kurio/checkout-contract'
import { getWalletConnection } from './wallet'

const error = (code: string, status: number) => HttpResponse.json({ code }, { status })
const settlementTimers = new Set<string>()

function publishOrder(owner: string, key: string, version: number) {
  publish({ name: 'order.updated', owner, data: { id: key + ':' + version, resourceId: key, version } })
}

function publishStock(order: Order) {
  for (const nftId of new Set(order.items.map(({ nftId }) => nftId))) {
    const version = updateCatalogRevision(nftId)
    publish({ name: 'nft.updated', data: { id: nftId + ':' + version, resourceId: nftId, version } })
  }
}

function scheduleSettlement(owner: string, key: string, stored: StoredOrder) {
  const storageKey = orderKey(owner, key)
  if (stored.settledPublished || settlementTimers.has(storageKey)) return
  settlementTimers.add(storageKey)
  setTimeout(() => {
    settlementTimers.delete(storageKey)
    void navigator.locks.request('kurio.mock.orders', () => {
      const raw = localStorage.getItem(storageKey)
      if (!raw) return
      const latest = JSON.parse(raw) as StoredOrder
      if (latest.settledPublished) return
      if (currentOrder(latest).status === 'pending') {
        scheduleSettlement(owner, key, latest)
        return
      }
      localStorage.setItem(storageKey, JSON.stringify({ ...latest, settledPublished: true }))
      publishOrder(owner, key, 2)
      if (latest.outcome === 'declined') publishStock(latest.order)
    })
  }, Math.max(0, stored.settlesAt - Date.now()))
}

export const orderHandlers = [
  http.post('/api/orders', async ({ request }) => {
    const body = await request.json().catch(() => null) as Partial<OrderRequest> | null
    const owner = getSessionUser(request)?.email
    if (!owner) return error('SESSION_REQUIRED', 401)
    const key = request.headers.get('Idempotency-Key')
    if (!key || !/^[a-z0-9-]{1,100}$/i.test(key) || typeof body?.provider !== 'string' ||
        !walletProviders.includes(body.provider) || !body.reviewedQuote) {
      return error('INVALID_ORDER', 400)
    }
    const { reviewedQuote, provider } = body
    const fingerprint = JSON.stringify(body)
    const storageKey = orderKey(owner, key)
    const scenario = request.headers.get('X-Kurio-Order-Scenario')
    const result = await navigator.locks.request('kurio.mock.orders', () => {
      const existing = localStorage.getItem(storageKey)
      if (existing) {
        const stored = JSON.parse(existing) as StoredOrder
        scheduleSettlement(owner, key, stored)
        return stored.fingerprint === fingerprint ? { order: currentOrder(stored) } : { code: 'IDEMPOTENCY_CONFLICT', status: 409 }
      }
      if (!getSessionUser(request)) return { code: 'SESSION_REQUIRED', status: 401 }
      if (Object.keys(validateCollector(body.collector)).length) return { code: 'INVALID_COLLECTOR', status: 400 }
      const wallet = getWalletConnection(request)
      if (!wallet || wallet.id !== body.walletConnectionId || wallet.provider !== provider) {
        return { code: 'WALLET_NOT_CONNECTED', status: 409 }
      }
      const fresh = buildQuote({ items: reviewedQuote.items, coupon: reviewedQuote.coupon ?? undefined })
      if (!('quote' in fresh)) return fresh
      if (!fresh.quote.items.length) return { code: 'INVALID_ORDER', status: 400 }
      if (JSON.stringify(fresh.quote) !== JSON.stringify(reviewedQuote)) return { code: 'QUOTE_CHANGED', status: 409 }
      const order: Order = {
        id: 'kurio-demo-' + key,
        status: 'pending',
        provider,
        wallet,
        quote: fresh.quote,
        date: new Date().toISOString(),
        items: fresh.quote.items.map((line) => {
          const nft = fixtures.find(({ id }) => id === line.nftId)!
          const edition = nft.editions.find(({ id }) => id === line.editionId)!
          return { ...cartItem(nft, edition, line.quantity), price: line.unitPrice }
        }),
      }
      const stored: StoredOrder = {
        order, fingerprint,
        settlesAt: Date.now() + (scenario === 'lost-response' ? 4200 : 800),
        outcome: scenario === 'declined' ? 'declined' : 'confirmed',
      }
      localStorage.setItem(storageKey, JSON.stringify(stored))
      scheduleSettlement(owner, key, stored)
      publishOrder(owner, key, 1)
      publishStock(order)
      return { order, created: true }
    })
    if ('code' in result && result.code !== undefined) return error(result.code, result.status)
    if (result.created && scenario === 'lost-response') {
      await delay(6000)
      return HttpResponse.error()
    }
    return HttpResponse.json(result.order, { status: result.created ? 201 : 200 })
  }),
  http.get('/api/orders/:key', ({ params, request }) => {
    const owner = getSessionUser(request)?.email
    if (!owner) return error('SESSION_REQUIRED', 401)
    const key = String(params.key)
    const raw = localStorage.getItem(orderKey(owner, key))
    if (!raw) return error('ORDER_NOT_FOUND', 404)
    const stored = JSON.parse(raw) as StoredOrder
    scheduleSettlement(owner, key, stored)
    return HttpResponse.json(currentOrder(stored))
  }),
]
