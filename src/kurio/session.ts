import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'

export interface SessionUser { name: string; email: string }
export interface Credentials { email: string; password: string; name?: string }
interface SessionResponse { user: SessionUser | null }
interface AuthResponse { user: SessionUser; token: string }

const tokenKey = 'kurio.session.token'
const sessionApi = axios.create({ baseURL: '/api', timeout: 5000 })
export const sessionQueryKey = ['session'] as const
export const sessionTokens = {
  get: () => sessionStorage.getItem(tokenKey),
  set: (token: string) => sessionStorage.setItem(tokenKey, token),
  clear: () => sessionStorage.removeItem(tokenKey),
}

export function sessionHeaders(token = sessionTokens.get()): Record<string, string> {
  return token ? { Authorization: 'Bearer ' + token } : {}
}

export const sessionQuery = queryOptions({
  queryKey: sessionQueryKey,
  staleTime: 1000,
  queryFn: async ({ signal }) => {
    const token = sessionTokens.get()
    try {
      const { data } = await sessionApi.get<SessionResponse>('/session', { signal, headers: sessionHeaders(token) })
      return data.user
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        if (token === sessionTokens.get()) sessionTokens.clear()
        return null
      }
      throw error
    }
  },
})

export const authenticateSession = ({ name, email, password }: Credentials) =>
  sessionApi.post<AuthResponse>(name === undefined ? '/session/login' : '/session/register', { name, email, password },
    { headers: sessionHeaders() }).then(({ data }) => data)

export const endSession = () => sessionApi.post('/session/logout', undefined, { headers: sessionHeaders() })
