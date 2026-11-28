export interface QuoteLine {
  nftId: string
  editionId: string
  quantity: number
}

export interface QuoteRequest {
  items: QuoteLine[]
  coupon?: string
}

export interface QuotedLine extends QuoteLine {
  unitPrice: string
  available: number
  subtotal: string
}

export interface CartQuote {
  items: QuotedLine[]
  coupon: string | null
  subtotal: string
  discount: string
  networkFee: string
  total: string
}

export type QuoteErrorCode = 'INVALID_QUOTE' | 'INVALID_COUPON' | 'EXPIRED_COUPON' | 'AVAILABILITY_CONFLICT'
