/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'

function read<T>(key: string, fallback: T): T {
  try {
    const value = sessionStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}

interface PreviewUser { name: string; email: string }

interface PreviewContext {
  user: PreviewUser | null
  signIn: (user: PreviewUser) => void
  signOut: () => void
  favorites: string[]
  toggleFavorite: (id: string) => void
}

const Context = createContext<PreviewContext | null>(null)

export function PreviewProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(() => read<PreviewUser | null>('kurio.preview.user', null))
  const [favorites, setFavorites] = useState(() => read<string[]>('kurio.preview.favorites', []))

  function signIn(next: PreviewUser) {
    sessionStorage.setItem('kurio.preview.user', JSON.stringify(next))
    setUser(next)
  }
  function signOut() {
    sessionStorage.removeItem('kurio.preview.user')
    setUser(null)
  }
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id]
    sessionStorage.setItem('kurio.preview.favorites', JSON.stringify(next))
    setFavorites(next)
  }

  return <Context.Provider value={{ user, signIn, signOut, favorites, toggleFavorite }}>{children}</Context.Provider>
}

export function usePreview() {
  const context = useContext(Context)
  if (!context) throw new Error("PreviewProvider is required")
  return context
}
