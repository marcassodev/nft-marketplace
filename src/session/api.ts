import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'

export interface SessionUser { name: string; email: string }
export interface Credentials { email: string; password: string; name?: string }
export interface SessionResponse { user: SessionUser | null }

export const sessionApi = axios.create({ baseURL: '/api/session', timeout: 5000 })

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async ({ signal }) => (await sessionApi.get<SessionResponse>('', { signal })).data,
  staleTime: 0,
})
