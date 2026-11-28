import type { WalletNetwork, WalletProvider } from './checkout-contract'

export interface CollectorProfile {
  display: string
  username: string
  email: string
  ens: string
  alias: string
  avatar: string | null
}

export interface SavedWallet {
  display: string
  alias: string
  network: WalletNetwork
  profile: string
  address: string
  secondary: string
  wallet: WalletProvider
  referral: string
  email: string
  ens: string
}

export type WalletSlot = 'primary' | 'secondary'
export type SavedWallets = Record<WalletSlot, SavedWallet | null>

export const avatarMaxBytes = 512 * 1024
export const avatarTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
