import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

if (import.meta.env.VITE_ENABLE_MOCKS === 'true' ||
  (import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCKS !== 'false')) {
  const { worker } = await import('./mocks/browser')
  await worker.start()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
