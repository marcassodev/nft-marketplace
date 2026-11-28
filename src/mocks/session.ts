import { http, HttpResponse } from 'msw'
import type { Credentials, SessionUser, SessionResponse } from '../session/api'

interface Account extends SessionUser { salt: number[]; verifier: string }
const sessionKey = 'kurio.demo.session'
const accountKey = (email: string) => 'kurio.demo.account.' + email
const readAccount = (email: string) => JSON.parse(localStorage.getItem(accountKey(email)) ?? 'null') as Account | null
const publicUser = ({ name, email }: SessionUser) => ({ name, email })

async function verify(password: string, salt: number[]) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new Uint8Array(salt), iterations: 600_000, hash: 'SHA-256' }, key, 256)
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function activeSession() {
  const stored = sessionStorage.getItem(sessionKey)
  if (!stored) return null
  const session = JSON.parse(stored) as { email?: string; expiresAt?: number } | null
  if (!session?.email || !session.expiresAt || session.expiresAt <= Date.now()) {
    sessionStorage.removeItem(sessionKey)
    return null
  }
  const account = readAccount(session.email)
  return account ? publicUser(account) : null
}

async function authenticate(request: Request, register: boolean) {
  const input = await request.json().catch(() => null) as Partial<Credentials> | null
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : ''
  const password = input?.password
  const name = typeof input?.name === 'string' ? input.name.trim() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' ||
    password.length < 6 || password.length > 256 || (register && !name)) {
    return HttpResponse.json({ message: 'Confira os dados informados.' }, { status: 400 })
  }
  let account = readAccount(email)
  if (register && !account) {
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    const verifier = await verify(password, salt)
    if (!readAccount(email)) {
      account = { name, email, salt, verifier }
      localStorage.setItem(accountKey(email), JSON.stringify(account))
      return startSession(account, 201)
    }
  }
  if (register) return HttpResponse.json({ message: 'Já existe uma conta com este e-mail.' }, { status: 409 })
  if (!account || await verify(password, account.salt) !== account.verifier) {
    return HttpResponse.json({ message: 'E-mail ou senha inválidos.' }, { status: 401 })
  }
  return startSession(account, 200)
}

function startSession(account: Account, status: number) {
  sessionStorage.setItem(sessionKey, JSON.stringify({ email: account.email, expiresAt: Date.now() + 60 * 60 * 1000 }))
  return HttpResponse.json<SessionResponse>({ user: publicUser(account) }, { status })
}

export const sessionHandlers = [
  http.get('/api/session', () => HttpResponse.json<SessionResponse>({ user: activeSession() })),
  http.post('/api/session/login', ({ request }) => authenticate(request, false)),
  http.post('/api/session/register', ({ request }) => authenticate(request, true)),
  http.post('/api/session/logout', () => {
    sessionStorage.removeItem(sessionKey)
    return new HttpResponse(null, { status: 204 })
  }),
]
