/* eslint-disable react-refresh/only-export-components */
import axios from 'axios'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authenticateSession, endSession, sessionQuery, sessionQueryKey, sessionTokens } from './session'
import type { Credentials, SessionUser } from './session'
import { changeFavorite, favoritesKey, favoritesQuery } from './favorites-api'
import type { FavoritesResponse } from './favorites-api'

interface PreviewContext {
  user: SessionUser | null
  sessionLoading: boolean
  sessionError: boolean
  retrySession: () => void
  authenticate: (credentials: Credentials) => Promise<string | null>
  signOut: () => Promise<string | null>
  favorites: string[]
  toggleFavorite: (id: string) => void
  favoritesPending: boolean
  favoriteSaving: boolean
  favoritesError: boolean
  favoriteFeedback: string
  retryFavorites: () => void
}

const Context = createContext<PreviewContext | null>(null)

export function PreviewProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const session = useQuery({
    ...sessionQuery,
    refetchInterval: ({ state }) => state.data ? 2000 : false,
  })
  const user = session.data ?? null
  const token = user ? sessionTokens.get() : null
  const previousOwner = useRef(user?.email)
  const favorites = useQuery(favoritesQuery(user?.email, token))
  const favoriteMutation = useMutation({
    mutationFn: ({ id, selected, credential }: { id: string; selected: boolean; credential: string }) =>
      changeFavorite(id, selected, credential),
  })
  const favoriteInFlight = useRef<string | null>(null)
  const [favoriteFeedback, setFavoriteFeedback] = useState<{ token: string; text: string }>()
  const login = useMutation({ mutationFn: authenticateSession, gcTime: 0 })
  const logout = useMutation({ mutationFn: endSession })

  useEffect(() => {
    const owner = previousOwner.current
    previousOwner.current = user?.email
    if (!owner || owner === user?.email) return
    client.removeQueries({ predicate: ({ queryKey }) =>
      ['order', 'cart-quote', 'cart', 'favorites', 'profile', 'wallets'].includes(String(queryKey[0])) && queryKey[1] === owner })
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
    setFavoriteFeedback(undefined)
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

  async function toggleFavorite(id: string) {
    if (!user || !token || !favorites.data || favoriteInFlight.current === token) return
    favoriteInFlight.current = token
    setFavoriteFeedback(undefined)
    const queryKey = favoritesKey(user.email)
    await client.cancelQueries({ queryKey, exact: true })
    const previous = client.getQueryData<FavoritesResponse>(queryKey) ?? favorites.data
    const selected = !previous.ids.includes(id)
    if (token !== sessionTokens.get()) {
      if (favoriteInFlight.current === token) favoriteInFlight.current = null
      return
    }
    client.setQueryData<FavoritesResponse>(queryKey, {
      ids: selected ? [...previous.ids, id] : previous.ids.filter((item) => item !== id),
    })
    try {
      const result = await favoriteMutation.mutateAsync({ id, selected, credential: token })
      if (token === sessionTokens.get()) client.setQueryData(queryKey, result)
    } catch {
      if (token === sessionTokens.get()) {
        client.setQueryData(queryKey, previous)
        setFavoriteFeedback({ token, text: 'Não foi possível atualizar os favoritos. Tente novamente.' })
      }
    } finally {
      if (favoriteInFlight.current === token) favoriteInFlight.current = null
      if (token === sessionTokens.get()) void client.invalidateQueries({ queryKey, exact: true })
    }
  }

  return <Context.Provider value={{
    user, authenticate, signOut, favorites: favorites.data?.ids ?? [], toggleFavorite,
    favoritesPending: Boolean(user && favorites.isPending),
    favoriteSaving: favoriteMutation.isPending && favoriteMutation.variables?.credential === token,
    favoritesError: favorites.isError,
    favoriteFeedback: favoriteFeedback?.token === token ? favoriteFeedback?.text ?? '' : '',
    retryFavorites: () => void favorites.refetch(),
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
