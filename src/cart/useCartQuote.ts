import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { cartQuoteQuery } from './quote-query'
import type { QuoteErrorCode, QuoteLine } from './quote-contract'

export function useCartQuote(items: QuoteLine[], coupon: string, owner: string | null = null) {
  const lines = items.map(({ nftId, editionId, quantity }) => ({ nftId, editionId, quantity }))
  const base = useQuery({ ...cartQuoteQuery({ items: lines }, owner), enabled: lines.length > 0 })
  const discounted = useQuery({
    ...cartQuoteQuery({ items: lines, coupon }, owner),
    enabled: lines.length > 0 && Boolean(coupon),
  })
  const code = axios.isAxiosError<{ code: QuoteErrorCode }>(discounted.error)
    ? discounted.error.response?.data.code : undefined
  const couponError = code === 'EXPIRED_COUPON' ? 'Este código promocional expirou.' :
    code === 'INVALID_COUPON' ? 'Código promocional inválido.' : ''
  return { current: coupon && !couponError ? discounted : base, couponError, lines }
}
