import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'
import type { Order, OrderRequest, OrderScenario } from './order-contract'
import { sessionHeaders } from './session'

const api = axios.create({ baseURL: '/api', timeout: 2000 })
api.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 &&
      error.config?.headers.get('Authorization') === sessionHeaders().Authorization) {
    window.dispatchEvent(new Event('kurio:session-required'))
  }
  return Promise.reject(error)
})

export interface OrderAttempt {
  key: string
  payload: OrderRequest
  scenario?: OrderScenario
}

export function createOrder({ key, payload, scenario }: OrderAttempt) {
  return api.post<Order>('/orders', payload, {
    headers: { ...sessionHeaders(), 'Idempotency-Key': key, 'X-Kurio-Order-Scenario': scenario },
  }).then(({ data }) => data)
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
