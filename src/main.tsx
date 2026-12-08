import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { applyPrefs } from './lib/prefs'
import { startAutoSync } from './lib/sync'

if (navigator.storage?.persist) void navigator.storage.persist()
applyPrefs()
startAutoSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
