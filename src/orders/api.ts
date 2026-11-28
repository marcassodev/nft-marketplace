import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'
import type { Order, OrderRequest } from './contracts'

const api = axios.create({ baseURL: '/api/orders', timeout: 5000 })

export async function placeOrder(request: OrderRequest, key: string) {
  return (await api.post<Order>('', request, { headers: { 'Idempotency-Key': key } })).data
}

export const orderQuery = (owner: string | undefined, id: string | null) => queryOptions({
  queryKey: ['order', owner, id],
  enabled: Boolean(owner && id),
  queryFn: async ({ signal }) => (await api.get<Order>('/' + encodeURIComponent(id!), { signal })).data,
})
