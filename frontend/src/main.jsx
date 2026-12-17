import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './styles/globals.css'

import { watchOutbox } from './utils/outbox'
import { API_BASE_URL } from './api/api'

// An account ID from the old SQLite service is not a Neon identity. Keep the
// IndexedDB queues separated by API origin and leave practice reports intact.
if (['bluesignal-local-demo','blue-authority-simulation'].includes(localStorage.getItem('token')) ||
    (import.meta.env.PROD && localStorage.getItem('session-api') !== API_BASE_URL)) {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  localStorage.setItem('session-api', API_BASE_URL)
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)


watchOutbox()
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { type: 'module' }).catch(() => console.warn('Offline launch unavailable'))
}
