import type { CartQuote } from '../cart/quote-contract'

export interface OrderRequest {
  quote: CartQuote
  wallet: string
}

export interface Order {
  id: string
  status: 'pending' | 'confirmed' | 'declined'
  quote: CartQuote
  wallet: string
  createdAt: string
  transactionId: string | null
  items: { name: string; edition: string }[]
}
