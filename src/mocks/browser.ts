import { setupWorker } from 'msw/browser'
import { handlers } from './catalog'

export const worker = setupWorker(...handlers)
