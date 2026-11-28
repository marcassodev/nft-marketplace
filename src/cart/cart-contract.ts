import type { CartItem } from './storage'

export interface CartResponse {
  items: CartItem[]
  version: number
}

export interface CartLineId { nftId: string; editionId: string }
export interface CartQuantity extends CartLineId { quantity: number }
