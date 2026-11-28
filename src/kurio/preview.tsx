/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext } from 'react'
import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { sessionApi, sessionQuery } from '../session/api'
import type { Credentials, SessionResponse, SessionUser } from '../session/api'
import type { ReactNode } from 'react'

function read<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const value = storage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}

const favoriteKey = (email: string) => 'kurio.demo.favorites.' + email

interface PreviewContext {
  user: SessionUser | null
  authenticate: (credentials: Credentials) => Promise<string | null>
  signOut: () => Promise<boolean>
  favorites: string[]
  toggleFavorite: (id: string) => void
}

const Context = createContext<PreviewContext | null>(null)

export function PreviewProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const session = useQuery({ ...sessionQuery, refetchInterval: 30_000 })
  const user = session.data?.user ?? null
  const favoriteQuery = useQuery({
    queryKey: ['preview-favorites', user?.email],
    queryFn: () => read<string[]>(localStorage, favoriteKey(user!.email), []),
    enabled: Boolean(user),
  })
  const favorites = user ? favoriteQuery.data ?? [] : []
  const login = useMutation({
    mutationFn: async (credentials: Credentials) => (await sessionApi.post<SessionResponse>(
      credentials.name === undefined ? '/login' : '/register', credentials,
    )).data,
  })
  const logout = useMutation({ mutationFn: () => sessionApi.post('/logout') })

  async function replaceSession(data: SessionResponse) {
    await client.cancelQueries({ queryKey: sessionQuery.queryKey })
    client.removeQueries({ queryKey: ['preview-favorites'] })
    client.removeQueries({ queryKey: ['cart-quote'] })
    client.removeQueries({ queryKey: ['order'] })
    client.setQueryData(sessionQuery.queryKey, data)
  }

  async function authenticate(credentials: Credentials) {
    try {
      await replaceSession(await login.mutateAsync(credentials))
      return null
    } catch (error) {
      return axios.isAxiosError<{ message: string }>(error)
        ? error.response?.data.message ?? 'Falha ao acessar a conta.'
        : 'Falha ao acessar a conta.'
    }
  }

  async function signOut() {
    try {
      await logout.mutateAsync()
      await replaceSession({ user: null })
      return true
    } catch {
      return false
    }
  }

  function toggleFavorite(id: string) {
    if (!user) return
    const key = favoriteKey(user.email)
    const current = read<string[]>(localStorage, key, [])
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    localStorage.setItem(key, JSON.stringify(next))
    client.setQueryData(['preview-favorites', user.email], next)
  }

  return <Context.Provider value={{ user, authenticate, signOut, favorites, toggleFavorite }}>{children}</Context.Provider>
}

export function usePreview() {
  const context = useContext(Context)
  if (!context) throw new Error('PreviewProvider is required')
  return context
}
