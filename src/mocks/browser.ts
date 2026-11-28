import { setupWorker } from 'msw/browser'
import { handlers } from './catalog'
import { quoteHandlers } from './quotes'
import { orderHandlers } from './orders'
import { sessionHandlers } from './session'
import { realtimeHandlers } from './realtime'
import { walletHandlers } from './wallet'
import { cartHandlers } from './cart'
import { favoriteHandlers } from './favorites'

import { accountHandlers } from './account'

import { controlHandlers } from './control'

export const worker = setupWorker(...controlHandlers, ...handlers, ...quoteHandlers, ...orderHandlers, ...sessionHandlers, ...realtimeHandlers, ...walletHandlers, ...cartHandlers, ...favoriteHandlers, ...accountHandlers)
