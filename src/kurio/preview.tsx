/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'

function read<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const value = storage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}

interface PreviewUser { name: string; email: string }
interface DemoAccount extends PreviewUser { salt: number[]; verifier: string }
interface Credentials { email: string; password: string; name?: string }

const accountKey = (email: string) => 'kurio.demo.account.' + email
const favoriteKey = (email: string) => 'kurio.demo.favorites.' + email
const sessionKey = 'kurio.demo.session'
const getAccount = (email: string) => read<DemoAccount | null>(localStorage, accountKey(email), null)
const publicUser = ({ name, email }: PreviewUser): PreviewUser => ({ name, email })

async function passwordVerifier(password: string, salt: number[]) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new Uint8Array(salt), iterations: 600_000, hash: 'SHA-256' }, key, 256)
  return Array.from(new Uint8Array(bits)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function activeAccount() {
  const email = read<string | null>(sessionStorage, sessionKey, null)
  return email ? getAccount(email) : null
}

export function hasPreviewSession() {
  return activeAccount() !== null
}

interface PreviewContext {
  user: PreviewUser | null
  authenticate: (credentials: Credentials) => Promise<string | null>
  signOut: () => void
  favorites: string[]
  toggleFavorite: (id: string) => void
}

const Context = createContext<PreviewContext | null>(null)

export function PreviewProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(() => {
    const account = activeAccount()
    return account ? publicUser(account) : null
  })
  const [favorites, setFavorites] = useState(() => user ? read<string[]>(localStorage, favoriteKey(user.email), []) : [])

  async function authenticate({ email, password, name }: Credentials) {
    try {
      const account = getAccount(email)
      if (name !== undefined) {
        if (!name.trim()) return 'Informe um nome de usuário.'
        if (account) return 'Já existe uma conta com este e-mail.'
        const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
        const verifier = await passwordVerifier(password, salt)
        if (getAccount(email)) return 'Já existe uma conta com este e-mail.'
        localStorage.setItem(accountKey(email), JSON.stringify({ name, email, salt, verifier }))
      } else if (!account || await passwordVerifier(password, account.salt) !== account.verifier) {
        return 'E-mail ou senha inválidos.'
      }
      sessionStorage.setItem(sessionKey, JSON.stringify(email))
      setFavorites(read<string[]>(localStorage, favoriteKey(email), []))
      setUser(name !== undefined ? { name, email } : publicUser(account!))
      return null
    } catch {
      return 'Não foi possível acessar a conta de demonstração.'
    }
  }

  function signOut() {
    sessionStorage.removeItem(sessionKey)
    setFavorites([])
    setUser(null)
  }

  function toggleFavorite(id: string) {
    if (!user) return
    const key = favoriteKey(user.email)
    const current = read<string[]>(localStorage, key, [])
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    localStorage.setItem(key, JSON.stringify(next))
    setFavorites(next)
  }

  return <Context.Provider value={{ user, authenticate, signOut, favorites, toggleFavorite }}>{children}</Context.Provider>
}

export function usePreview() {
  const context = useContext(Context)
  if (!context) throw new Error('PreviewProvider is required')
  return context
}
