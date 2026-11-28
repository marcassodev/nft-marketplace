import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'
import type { Order, OrderRequest, OrderScenario } from './order-contract'
import { sessionHeaders } from './session'
import { accountApi as api } from './account-api'
import type { WalletConnection, WalletSelection } from './checkout-contract'

export interface OrderAttempt {
  key: string
  payload: OrderRequest
  scenario?: OrderScenario
}

export function createOrder({ key, payload, scenario }: OrderAttempt) {
  return api.post<Order>('/orders', payload, {
    timeout: 2000,
    headers: { ...sessionHeaders(), 'Idempotency-Key': key, 'X-Kurio-Order-Scenario': scenario },
  }).then(({ data }) => data)
}

export function connectCheckoutWallet(selection: WalletSelection, scenario?: 'declined') {
  return api.post<WalletConnection>('/checkout/wallet', selection, {
    headers: { ...sessionHeaders(), 'X-Kurio-Wallet-Scenario': scenario },
  }).then(({ data }) => data)
}

export function disconnectCheckoutWallet(id: string) {
  return api.delete('/checkout/wallet/' + encodeURIComponent(id), { headers: sessionHeaders() })
}

export function orderQuery(owner: string | undefined, key: string | undefined) {
  return queryOptions({
    queryKey: ['order', owner, key],
    queryFn: async ({ signal }) => {
      try {
        return (await api.get<Order>('/orders/' + key, { signal, headers: sessionHeaders() })).data
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) return null
        throw error
      }
    },
    enabled: Boolean(owner && key),
  })
}

export const pendingOrderKey = (email?: string) => 'kurio.pending-order.' + email
export const receiptOrderKey = (email?: string) => 'kurio.confirmed-order.' + email
