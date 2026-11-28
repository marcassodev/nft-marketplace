import { setupWorker } from 'msw/browser'
import { handlers } from './catalog'
import { quoteHandlers } from './quotes'

export const worker = setupWorker(...handlers, ...quoteHandlers)
