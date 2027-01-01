import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AuthGate from './AuthGate.jsx'
import UpdateBanner from './UpdateBanner.jsx'
import ErrorGuard from './ErrorGuard.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorGuard><AuthGate /></ErrorGuard>
    <UpdateBanner />
  </StrictMode>,
)
