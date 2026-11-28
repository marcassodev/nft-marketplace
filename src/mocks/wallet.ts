import { delay, http, HttpResponse } from 'msw'
import { isWalletSelection } from '../kurio/checkout-contract'
import type { WalletConnection } from '../kurio/checkout-contract'
import { getSessionUser, getToken } from './session'

const walletKey = (token: string) => 'kurio.mock.connected-wallet.' + token
const refusedKey = (token: string) => 'kurio.mock.wallet-refusal.' + token
const error = (code: string, status: number) => HttpResponse.json({ code }, { status })

export function getWalletConnection(request: Request): WalletConnection | null {
  const token = getToken(request)
  return token ? JSON.parse(localStorage.getItem(walletKey(token)) || 'null') as WalletConnection | null : null
}

export const walletHandlers = [
  http.post('/api/checkout/wallet', async ({ request }) => {
    const selection: unknown = await request.json().catch(() => null)
    const token = getToken(request)
    if (!token || !getSessionUser(request)) return error('SESSION_REQUIRED', 401)
    if (!isWalletSelection(selection)) return error('INVALID_WALLET', 400)
    await delay(250)
    if (!getSessionUser(request)) return error('SESSION_REQUIRED', 401)
    if (request.headers.get('X-Kurio-Wallet-Scenario') === 'declined' && !localStorage.getItem(refusedKey(token))) {
      localStorage.setItem(refusedKey(token), 'true')
      return error('WALLET_DECLINED', 409)
    }
    const wallet = { id: crypto.randomUUID(), ...selection }
    localStorage.setItem(walletKey(token), JSON.stringify(wallet))
    return HttpResponse.json(wallet, { status: 201 })
  }),
  http.delete('/api/checkout/wallet/:id', ({ request, params }) => {
    const token = getToken(request)
    if (!token || !getSessionUser(request)) return error('SESSION_REQUIRED', 401)
    if (getWalletConnection(request)?.id === params.id) localStorage.removeItem(walletKey(token))
    return new HttpResponse(null, { status: 204 })
  }),
]
