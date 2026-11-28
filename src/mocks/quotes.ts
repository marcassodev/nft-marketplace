import Decimal from 'decimal.js'
import { http, HttpResponse } from 'msw'
import type { CartQuote, QuoteErrorCode, QuotedLine, QuoteRequest } from '../cart/quote-contract'
import { currentCatalog } from './catalog'

const Eth = Decimal.clone({ precision: 64 })

function quoteError(code: QuoteErrorCode, status: number) {
  return { code, status } as const
}

function isRequest(value: unknown): value is QuoteRequest {
  if (!value || typeof value !== 'object') return false
  const request = value as Partial<QuoteRequest>
  return Array.isArray(request.items) &&
    (request.coupon === undefined || typeof request.coupon === 'string') &&
    request.items.every((item) => item && typeof item.nftId === 'string' &&
      typeof item.editionId === 'string' && Number.isSafeInteger(item.quantity) && item.quantity > 0)
}

export function buildQuote(body: unknown) {
  if (!isRequest(body)) return quoteError('INVALID_QUOTE', 400)

  const coupon = body.coupon?.trim().toUpperCase() || null
  if (coupon === 'EXPIRED') return quoteError('EXPIRED_COUPON', 422)
  if (coupon && coupon !== 'KURIO10') return quoteError('INVALID_COUPON', 422)

  const items: QuotedLine[] = []
  const catalog = currentCatalog()
  const seen = new Set<string>()
  let subtotal = new Eth(0)
  for (const line of body.items) {
    const key = JSON.stringify([line.nftId, line.editionId])
    if (seen.has(key)) return quoteError('INVALID_QUOTE', 400)
    seen.add(key)
    const edition = catalog.find((nft) => nft.id === line.nftId)?.editions.find((item) => item.id === line.editionId)
    if (!edition || line.quantity > edition.available) return quoteError('AVAILABILITY_CONFLICT', 409)
    const lineSubtotal = new Eth(edition.price).times(line.quantity)
    items.push({ nftId: line.nftId, editionId: line.editionId, quantity: line.quantity, unitPrice: edition.price,
      available: edition.available, subtotal: lineSubtotal.toFixed() })
    subtotal = subtotal.plus(lineSubtotal)
  }

  const discount = coupon ? subtotal.times('0.1') : new Eth(0)
  const networkFee = new Eth(items.length ? '0.001' : '0')
  const quote: CartQuote = {
    items,
    coupon,
    subtotal: subtotal.toFixed(),
    discount: discount.toFixed(),
    networkFee: networkFee.toFixed(),
    total: subtotal.minus(discount).plus(networkFee).toFixed(),
  }
  return { quote } as const
}

export const quoteHandlers = [
  http.post('/api/quotes', async ({ request }) => {
    const result = buildQuote(await request.json().catch(() => null))
    return 'quote' in result ? HttpResponse.json(result.quote) : HttpResponse.json({ code: result.code }, { status: result.status })
  }),
]
