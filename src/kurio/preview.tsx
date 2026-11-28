/* eslint-disable react-refresh/only-export-components */
import axios from 'axios'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authenticateSession, endSession, sessionQuery, sessionQueryKey, sessionTokens } from './session'
import type { Credentials, SessionUser } from './session'

function favoritesFor(email?: string): string[] {
  if (!email) return []
  try { return JSON.parse(localStorage.getItem('kurio.demo.favorites.' + email) || '[]') as string[] }
  catch { return [] }
}

interface PreviewContext {
  user: SessionUser | null
  sessionLoading: boolean
  sessionError: boolean
  retrySession: () => void
  authenticate: (credentials: Credentials) => Promise<string | null>
  signOut: () => Promise<string | null>
  favorites: string[]
  toggleFavorite: (id: string) => void
}

const Context = createContext<PreviewContext | null>(null)

export function PreviewProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const session = useQuery({
    ...sessionQuery,
    refetchInterval: ({ state }) => state.data ? 2000 : false,
  })
  const user = session.data ?? null
  const previousOwner = useRef(user?.email)
  const [favoriteEdit, setFavoriteEdit] = useState<{ email: string; ids: string[] }>()
  const login = useMutation({ mutationFn: authenticateSession, gcTime: 0 })
  const logout = useMutation({ mutationFn: endSession })

  useEffect(() => {
    const owner = previousOwner.current
    previousOwner.current = user?.email
    if (!owner || owner === user?.email) return
    client.removeQueries({ predicate: ({ queryKey }) =>
      (queryKey[0] === 'order' || queryKey[0] === 'cart-quote') && queryKey[1] === owner })
  }, [client, user?.email])

  useEffect(() => {
    function refresh() { void client.invalidateQueries({ queryKey: sessionQueryKey }) }
    window.addEventListener('kurio:session-required', refresh)
    return () => window.removeEventListener('kurio:session-required', refresh)
  }, [client])

  async function updateSession(next: SessionUser | null, token?: string) {
    await client.cancelQueries({ queryKey: sessionQueryKey })
    if (token) sessionTokens.set(token)
    else sessionTokens.clear()
    setFavoriteEdit(undefined)
    client.setQueryData(sessionQueryKey, next)
  }

  async function authenticate(credentials: Credentials) {
    try {
      const result = await login.mutateAsync(credentials)
      await updateSession(result.user, result.token)
      login.reset()
      return null
    } catch (error) {
      login.reset()
      const code = axios.isAxiosError<{ code: string }>(error) ? error.response?.data.code : undefined
      if (code === 'ACCOUNT_CONFLICT') return 'Já existe uma conta com este e-mail.'
      if (code === 'INVALID_CREDENTIALS') return 'E-mail ou senha inválidos.'
      if (code === 'INVALID_REGISTRATION') return 'Confira o nome, o e-mail e a senha.'
      return 'Não foi possível acessar a conta de demonstração.'
    }
  }

  async function signOut() {
    try {
      await logout.mutateAsync()
      await updateSession(null)
      return null
    } catch {
      return 'Não foi possível sair da conta. Tente novamente.'
    }
  }

  function toggleFavorite(id: string) {
    if (!user) return
    const current = favoritesFor(user.email)
    const ids = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    localStorage.setItem('kurio.demo.favorites.' + user.email, JSON.stringify(ids))
    setFavoriteEdit({ email: user.email, ids })
  }

  const favorites = favoriteEdit && favoriteEdit.email === user?.email ? favoriteEdit.ids : favoritesFor(user?.email)

  return <Context.Provider value={{
    user, authenticate, signOut, favorites, toggleFavorite,
    sessionLoading: session.isPending && Boolean(sessionTokens.get()),
    sessionError: session.isError && session.data === undefined,
    retrySession: () => void session.refetch(),
  }}>{children}</Context.Provider>
}

export function usePreview() {
  const context = useContext(Context)
  if (!context) throw new Error('PreviewProvider is required')
  return context
}
