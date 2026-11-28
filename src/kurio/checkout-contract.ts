export const walletProviders = ['WalletConnect', 'MetaMask', 'Coinbase Wallet'] as const
export const walletNetworks = ['Ethereum', 'Polygon'] as const
export type WalletProvider = typeof walletProviders[number]
export type WalletNetwork = typeof walletNetworks[number]

export interface WalletSelection {
  provider: WalletProvider
  network: WalletNetwork
  address: string
}

export interface WalletConnection extends WalletSelection { id: string }

export interface CollectorDetails {
  display: string
  alias: string
  profile: string
  email: string
  notes: string
}

export function validateCollector(value: unknown) {
  const input = (value && typeof value === 'object' ? value : {}) as Partial<CollectorDetails>
  const errors: Partial<Record<keyof CollectorDetails, string>> = {}
  for (const name of ['display', 'alias', 'profile'] as const) {
    if (typeof input[name] !== 'string' || input[name].trim().length < 2 || input[name].trim().length > 100) {
      errors[name] = 'Use de 2 a 100 caracteres.'
    }
  }
  if (typeof input.email !== 'string' || input.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    errors.email = 'Informe um e-mail válido.'
  }
  if (typeof input.notes !== 'string' || input.notes.length > 500) errors.notes = 'Use até 500 caracteres.'
  return errors
}

export function isWalletAddress(value: unknown): value is string {
  return typeof value === 'string' && /^0x[\da-f]{40}$/i.test(value)
}

export function isWalletSelection(value: unknown): value is WalletSelection {
  if (typeof value !== 'object' || !value) return false
  const selection = value as WalletSelection
  return walletProviders.includes(selection.provider) && walletNetworks.includes(selection.network) && isWalletAddress(selection.address)
}
