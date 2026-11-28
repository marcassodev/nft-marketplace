import { setupWorker } from 'msw/browser'
import { handlers } from './catalog'
import { quoteHandlers } from './quotes'
import { orderHandlers } from './orders'

export const worker = setupWorker(...handlers, ...quoteHandlers, ...orderHandlers)
