import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

// A tab left open during a new release asks for files that no longer exist. Load the page again, once.
addEventListener('vite:preloadError', (e) => {
  try { if (Date.now() - Number(sessionStorage.getItem('baori-reload') ?? 0) < 60_000) return; sessionStorage.setItem('baori-reload', String(Date.now())) } catch { return }
  e.preventDefault(); location.reload()
})
// Keeps a copy of the course on the device, so it also works without a network.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) addEventListener('load', () => { void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}) })
