import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

if (import.meta.env.VITE_ENABLE_MOCKS === 'true' ||
  (import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCKS !== 'false')) {
  const { worker } = await import('./mocks/browser')
  await worker.start({ quiet: true })
}

// Engine.IO captures the WebSocket constructor when its module loads.
const { default: App } = await import('./App')

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
