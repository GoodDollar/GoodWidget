import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { initializeAiCreditsAnalytics } from './analytics/aiCreditsAnalytics'

// Runs once per page load, before the app renders; a no-op unless a container id is configured.
initializeAiCreditsAnalytics(import.meta.env.VITE_AI_CREDITS_GTM_CONTAINER_ID)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
