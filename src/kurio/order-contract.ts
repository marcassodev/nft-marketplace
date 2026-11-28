import type { CartQuote } from '../cart/quote-contract'
import type { CartItem } from '../cart/storage'
import type { CollectorDetails, WalletConnection, WalletProvider } from './checkout-contract'

export const orderScenarios = ['lost-response', 'declined'] as const
export type OrderScenario = typeof orderScenarios[number]

export interface OrderRequest {
  reviewedQuote: CartQuote
  provider: WalletProvider
  collector: CollectorDetails
  walletConnectionId: string
}

export interface Order {
  id: string
  status: 'pending' | 'confirmed' | 'declined'
  items: CartItem[]
  quote: CartQuote
  provider: string
  wallet?: WalletConnection
  date: string
}
