import { queryOptions } from '@tanstack/react-query'
import axios from 'axios'
import type { CartQuote, QuoteRequest } from './quote-contract'

const api = axios.create({ baseURL: '/api', timeout: 5000 })

export async function requestCartQuote(request: QuoteRequest, signal?: AbortSignal) {
  return (await api.post<CartQuote>('/quotes', request, { signal })).data
}

export function cartQuoteQuery(request: QuoteRequest, owner: string | null = null) {
  return queryOptions({
    queryKey: ['cart-quote', owner, request],
    queryFn: ({ signal }) => requestCartQuote(request, signal),
  })
}
