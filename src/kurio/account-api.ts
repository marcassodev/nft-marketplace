import axios from 'axios'
import { queryOptions } from '@tanstack/react-query'
import type { CollectorProfile, SavedWallets, WalletSlot } from './account-contract'
import { sessionHeaders, sessionTokens } from './session'

export const accountApi = axios.create({ baseURL: '/api', timeout: 5000 })
accountApi.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401) {
    const authorization = error.config?.headers.get('Authorization')
    if (authorization && authorization === sessionHeaders().Authorization) {
      window.dispatchEvent(new Event('kurio:session-required'))
    }
  }
  return Promise.reject(error)
})

export const profileQuery = (owner: string | undefined, token = sessionTokens.get()) => queryOptions({
  queryKey: ['profile', owner, token],
  enabled: Boolean(owner && token),
  queryFn: async ({ signal }) => (await accountApi.get<CollectorProfile>('/profile', { signal, headers: sessionHeaders(token) })).data,
})

export const walletsQuery = (owner: string | undefined, token = sessionTokens.get()) => queryOptions({
  queryKey: ['wallets', owner, token],
  enabled: Boolean(owner && token),
  queryFn: async ({ signal }) => (await accountApi.get<SavedWallets>('/wallets', { signal, headers: sessionHeaders(token) })).data,
})

export async function saveProfile(profile: CollectorProfile, token: string | null) {
  return (await accountApi.patch<CollectorProfile>('/profile', profile, { headers: sessionHeaders(token) })).data
}

export async function saveWallet(slot: WalletSlot, wallet: Record<string, string>, token: string | null) {
  return (await accountApi.put<SavedWallets>('/wallets/' + slot, wallet, { headers: sessionHeaders(token) })).data
}

export async function changePassword(current: string, next: string, token: string | null) {
  await accountApi.patch('/profile/password', { current, next }, { headers: sessionHeaders(token) })
}

export function accountError(error: unknown) {
  const code = axios.isAxiosError<{ code: string }>(error) ? error.response?.data.code : undefined
  switch (code) {
    case 'INVALID_PROFILE': return 'Confira os dados e o formato do avatar.'
    case 'INVALID_WALLET': return 'Confira os dados e informe um endereço 0x com 40 dígitos hexadecimais.'
    case 'WALLET_CONFLICT': return 'Este endereço já está cadastrado nesta rede.'
    case 'PASSWORD_MISMATCH': return 'A senha atual está incorreta.'
    case 'INVALID_PASSWORD': return 'Escolha uma senha diferente com 6 a 128 caracteres.'
    default: return 'Não foi possível salvar. Tente novamente.'
  }
}
