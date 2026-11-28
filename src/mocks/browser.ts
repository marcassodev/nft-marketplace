import { setupWorker } from 'msw/browser'
import { handlers } from './catalog'
import { quoteHandlers } from './quotes'

import { sessionHandlers } from './session'

import { orderHandlers } from './orders'

export const worker = setupWorker(...handlers, ...quoteHandlers, ...sessionHandlers, ...orderHandlers)
