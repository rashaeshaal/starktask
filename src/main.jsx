import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/plus-jakarta-sans'
import './index.css'
import App from './App.jsx'
import PwaInstallPrompt from './PwaInstallPrompt.jsx'
import PwaUpdateNotice from './PwaUpdateNotice'
import { AuthProvider } from './AuthContext.jsx'
import { ToastProvider } from './ToastContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <ToastProvider>
        <App />
        <PwaInstallPrompt />
        <PwaUpdateNotice />
      </ToastProvider>
    </AuthProvider>
  </StrictMode>,
)
