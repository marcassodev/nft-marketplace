import { http, HttpResponse } from 'msw'
import type { CollectorProfile, SavedWallet, SavedWallets } from '../kurio/account-contract'
import { avatarMaxBytes, avatarTypes } from '../kurio/account-contract'
import { isWalletSelection } from '../kurio/checkout-contract'
import type { SessionUser } from '../kurio/session'
import { getSessionUser } from './session'

const error = (code: string, status = 400) => HttpResponse.json({ code }, { status })
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const profileKey = (email: string) => 'kurio.account.profile.' + email
const walletsKey = (email: string) => 'kurio.account.wallets.' + email

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback }
  catch { return fallback }
}

function profile(user: SessionUser) {
  return read<CollectorProfile>(profileKey(user.email), {
    display: user.name, username: user.name, email: user.email, ens: '', alias: '', avatar: null,
  })
}

function wallets(email: string): SavedWallets {
  return read(walletsKey(email), { primary: null, secondary: null })
}

function fields(value: unknown, ranges: Record<string, [number, number]>) {
  if (typeof value !== 'object' || !value) return null
  const values = value as Record<string, unknown>
  const result: Record<string, string> = {}
  for (const [name, [min, max]] of Object.entries(ranges)) {
    const field = values[name]
    if (typeof field !== 'string') return null
    const trimmed = field.trim()
    if (trimmed.length < min || trimmed.length > max) return null
    result[name] = trimmed
  }
  return result
}

function validAvatar(avatar: unknown): avatar is string | null {
  if (avatar === null) return true
  if (typeof avatar !== 'string' || avatar.length > 64 + Math.ceil(avatarMaxBytes / 3) * 4) return false
  const match = /^data:([^;]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatar)
  return Boolean(match && avatarTypes.includes(match[1]) && match[2].length % 4 === 0 &&
    match[2].length / 4 * 3 - (match[2].match(/=+$/)?.[0].length ?? 0) <= avatarMaxBytes)
}

export const accountHandlers = [
  http.get('/api/profile', ({ request }) => {
    const user = getSessionUser(request)
    return user ? HttpResponse.json(profile(user)) : error('SESSION_EXPIRED', 401)
  }),
  http.patch('/api/profile', async ({ request }) => {
    const body = await request.json().catch(() => null) as Partial<CollectorProfile> | null
    const user = getSessionUser(request)
    if (!user) return error('SESSION_EXPIRED', 401)
    const values = fields(body, { display: [2, 100], username: [2, 100], email: [3, 254], ens: [0, 255], alias: [0, 100] })
    if (!values || !emailPattern.test(values.email) || !validAvatar(body?.avatar)) return error('INVALID_PROFILE')
    const next = { ...values, avatar: body.avatar }
    localStorage.setItem(profileKey(user.email), JSON.stringify(next))
    return HttpResponse.json(next)
  }),
  http.get('/api/wallets', ({ request }) => {
    const user = getSessionUser(request)
    return user ? HttpResponse.json(wallets(user.email)) : error('SESSION_EXPIRED', 401)
  }),
  http.put('/api/wallets/:slot', async ({ request, params }) => {
    const body = await request.json().catch(() => null)
    const user = getSessionUser(request)
    if (!user) return error('SESSION_EXPIRED', 401)
    const slot = params.slot
    if (slot !== 'primary' && slot !== 'secondary') return error('WALLET_NOT_FOUND', 404)
    const values = fields(body, { display: [2, 100], alias: [2, 100], profile: [2, 100], email: [3, 254],
      address: [42, 42], network: [1, 20], wallet: [1, 40], secondary: [0, 255], ens: [0, 255], referral: [0, 100] })
    if (!values || !emailPattern.test(values.email) ||
      !isWalletSelection({ address: values.address, network: values.network, provider: values.wallet })) return error('INVALID_WALLET')
    const save = () => {
      const current = wallets(user.email)
      const other = current[slot === 'primary' ? 'secondary' : 'primary']
      if (other?.address.toLowerCase() === values.address.toLowerCase() && other.network === values.network) {
        return error('WALLET_CONFLICT', 409)
      }
      const next = { ...current, [slot]: values as unknown as SavedWallet }
      localStorage.setItem(walletsKey(user.email), JSON.stringify(next))
      return HttpResponse.json(next, { status: current[slot] ? 200 : 201 })
    }
    return navigator.locks ? navigator.locks.request(walletsKey(user.email), save) : save()
  }),
]
