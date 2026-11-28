import Decimal from 'decimal.js'
import type { CartItem } from './storage'

export function getTotals(items: CartItem[], discount = false) {
  const subtotal = items.reduce((sum, item) => sum.plus(new Decimal(item.price).times(item.quantity)), new Decimal(0))
  const reduction = discount ? subtotal.times('0.1') : new Decimal(0)
  const fee = new Decimal(items.length ? '0.016' : 0)
  return { subtotal, reduction, fee, total: subtotal.minus(reduction).plus(fee) }
}
