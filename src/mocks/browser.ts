import { setupWorker } from 'msw/browser'
import { handlers } from './catalog'
import { quoteHandlers } from './quotes'
import { orderHandlers } from './orders'
import { sessionHandlers } from './session'
import { realtimeHandlers } from './realtime'

export const worker = setupWorker(...handlers, ...quoteHandlers, ...orderHandlers, ...sessionHandlers, ...realtimeHandlers)
