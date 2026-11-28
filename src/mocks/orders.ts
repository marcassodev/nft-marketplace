import { http, HttpResponse } from 'msw'
import type { Order, OrderRequest } from '../orders/contracts'
import { fixtures } from './catalog'
import { calculateQuote } from './quotes'
import { activeSession } from './session'

interface Attempt { key: string; payload: string; order: Order }

const attemptsKey = (email: string) => 'kurio.orders.v1.' + email
const error = (code: string, status: number) => HttpResponse.json({ code }, { status })

function readAttempts(email: string): Attempt[] {
  return JSON.parse(localStorage.getItem(attemptsKey(email)) ?? '[]') as Attempt[]
}

export const orderHandlers = [
  http.post('/api/orders', async ({ request }) => {
    const owner = activeSession()
    if (!owner) return error('SESSION_REQUIRED', 401)
    const key = request.headers.get('Idempotency-Key')
    const body = await request.json().catch(() => null) as Partial<OrderRequest> | null
    if (!key || key.length > 128 || typeof body?.wallet !== 'string' || !body.wallet.trim() ||
      !Array.isArray(body.quote?.items) || !body.quote.items.length) {
      return error('INVALID_ORDER', 400)
    }
    if (activeSession()?.email !== owner.email) return error('SESSION_REQUIRED', 401)

    const attempts = readAttempts(owner.email)
    const payload = JSON.stringify({ quote: body.quote, wallet: body.wallet })
    const previous = attempts.find((attempt) => attempt.key === key)
    if (previous) {
      return previous.payload === payload ? HttpResponse.json(previous.order) : error('IDEMPOTENCY_CONFLICT', 409)
    }

    const result = calculateQuote({ items: body.quote.items, coupon: body.quote.coupon ?? undefined })
    if ('code' in result) return error(result.code, result.status)
    if (JSON.stringify(result.quote) !== JSON.stringify(body.quote)) {
      return HttpResponse.json({ code: 'QUOTE_CHANGED', quote: result.quote }, { status: 409 })
    }

    const id = crypto.randomUUID()
    const order: Order = {
      id,
      status: 'confirmed',
      quote: result.quote,
      wallet: body.wallet,
      createdAt: new Date().toISOString(),
      transactionId: 'sim-' + id,
      items: result.quote.items.map((line) => {
        const nft = fixtures.find((item) => item.id === line.nftId)!
        const edition = nft.editions.find((item) => item.id === line.editionId)!
        return { name: nft.name, edition: edition.label }
      }),
    }
    localStorage.setItem(attemptsKey(owner.email), JSON.stringify([...attempts, { key, payload, order }]))
    // Recover the already-persisted order if the first response is lost.
    if (sessionStorage.getItem('kurio.scenario') === 'order-response-lost') {
      return HttpResponse.error()
    }
    return HttpResponse.json(order, { status: 201 })
  }),
  http.get('/api/orders/:id', ({ params }) => {
    const owner = activeSession()
    if (!owner) return error('SESSION_REQUIRED', 401)
    const attempt = readAttempts(owner.email).find(({ order }) => order.id === params.id)
    return attempt ? HttpResponse.json(attempt.order) : error('ORDER_NOT_FOUND', 404)
  }),
]
