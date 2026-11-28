import { http, HttpResponse } from 'msw'
import type { Credentials, SessionUser } from '../kurio/session'

interface DemoAccount extends SessionUser { salt: number[]; verifier: string }
interface StoredSession { email: string; expiresAt: number }

const accountKey = (email: string) => 'kurio.demo.account.' + email
const sessionKey = (token: string) => 'kurio.mock.session.' + token
const error = (code: string, status: number) => HttpResponse.json({ code }, { status })
const publicUser = ({ name, email }: SessionUser): SessionUser => ({ name, email })
const demoAccounts: DemoAccount[] = [
  { name: 'Lia Demo', email: 'lia@example.test', salt: Array(16).fill(1),
    verifier: '55ec3f3d6f75ea9fd619af721fd4823bed126cb794a3d3f4797a371d9bf12955' },
  { name: 'Rui Demo', email: 'rui@example.test', salt: Array(16).fill(2),
    verifier: '19d65b9c3f97c416040e31b6df93fceae49dd1c60e3584f96c2ea1b898d58c1d' },
]
const getAccount = (email: string): DemoAccount | null =>
  JSON.parse(localStorage.getItem(accountKey(email)) || 'null') ?? demoAccounts.find((account) => account.email === email) ?? null
export const getToken = (request: Request) => /^Bearer ([a-z0-9-]+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1]

async function passwordVerifier(password: string, salt: number[]) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new Uint8Array(salt), iterations: 600_000, hash: 'SHA-256' }, key, 256)
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function endSession(request: Request) {
  const token = getToken(request)
  if (token) localStorage.removeItem(sessionKey(token))
  return new HttpResponse(null, { status: 204 })
}

export function getSessionUser(request: Request): SessionUser | null {
  return getSessionUserForToken(getToken(request))
}

export function getSessionUserForToken(token?: string | null): SessionUser | null {
  if (!token) return null
  const stored = JSON.parse(localStorage.getItem(sessionKey(token)) || 'null') as StoredSession | null
  if (!stored || stored.expiresAt <= Date.now()) {
    localStorage.removeItem(sessionKey(token))
    return null
  }
  const account = getAccount(stored.email)
  return account ? publicUser(account) : null
}

function startSession(request: Request, user: SessionUser, status: number) {
  endSession(request)
  const token = crypto.randomUUID()
  const session: StoredSession = { email: user.email, expiresAt: Date.now() + 60 * 60 * 1000 }
  localStorage.setItem(sessionKey(token), JSON.stringify(session))
  return HttpResponse.json({ user: publicUser(user), token }, { status })
}

async function credentials(request: Request) {
  const body = await request.json().catch(() => null) as Partial<Credentials> | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  return { email, password, name }
}

export const sessionHandlers = [
  http.get('/api/session', ({ request }) => {
    if (!request.headers.has('Authorization')) return HttpResponse.json({ user: null })
    const user = getSessionUser(request)
    return user ? HttpResponse.json({ user }) : error('SESSION_EXPIRED', 401)
  }),
  http.post('/api/session/register', async ({ request }) => {
    const { email, password, name } = await credentials(request)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 100 || password.length < 6 || password.length > 128) {
      return error('INVALID_REGISTRATION', 400)
    }
    if (getAccount(email)) return error('ACCOUNT_CONFLICT', 409)
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    const verifier = await passwordVerifier(password, salt)
    const register = () => {
      if (getAccount(email)) return error('ACCOUNT_CONFLICT', 409)
      const account = { name, email, salt, verifier }
      localStorage.setItem(accountKey(email), JSON.stringify(account))
      return startSession(request, account, 201)
    }
    return navigator.locks ? navigator.locks.request(accountKey(email), register) : register()
  }),
  http.post('/api/session/login', async ({ request }) => {
    const { email, password } = await credentials(request)
    const account = getAccount(email)
    if (!account || password.length > 128 || await passwordVerifier(password, account.salt) !== account.verifier) {
      return error('INVALID_CREDENTIALS', 401)
    }
    return startSession(request, account, 200)
  }),
  http.patch('/api/profile/password', async ({ request }) => {
    const body = await request.json().catch(() => null) as { current?: unknown; next?: unknown } | null
    const user = getSessionUser(request)
    if (!user) return error('SESSION_EXPIRED', 401)
    const { current, next } = body ?? {}
    if (typeof current !== 'string' || !current || current.length > 128 ||
      typeof next !== 'string' || next.length < 6 || next.length > 128 || next === current) {
      return error('INVALID_PASSWORD', 400)
    }
    const change = async () => {
      const account = getAccount(user.email)
      if (!account || await passwordVerifier(current, account.salt) !== account.verifier) {
        return error('PASSWORD_MISMATCH', 422)
      }
      const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      const verifier = await passwordVerifier(next, salt)
      if (getSessionUser(request)?.email !== user.email) return error('SESSION_EXPIRED', 401)
      if (getAccount(user.email)?.verifier !== account.verifier) return error('PASSWORD_MISMATCH', 422)
      localStorage.setItem(accountKey(user.email), JSON.stringify({ ...account, salt, verifier }))
      return new HttpResponse(null, { status: 204 })
    }
    return navigator.locks ? navigator.locks.request(accountKey(user.email), change) : change()
  }),
  http.post('/api/session/logout', ({ request }) => endSession(request)),
  http.post('/api/session/expire', ({ request }) => {
    const token = getToken(request)
    const user = getSessionUser(request)
    if (!token || !user) return error('SESSION_EXPIRED', 401)
    localStorage.setItem(sessionKey(token), JSON.stringify({ email: user.email, expiresAt: Date.now() - 1 }))
    return new HttpResponse(null, { status: 204 })
  }),
]
