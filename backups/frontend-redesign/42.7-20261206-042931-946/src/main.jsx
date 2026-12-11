import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import { AuthProvider } from './context/AuthContext.jsx'
import { CartProvider } from './context/CartContext.jsx'

import WebsiteSettingsProvider from './context/WebsiteSettingsProvider.jsx'

import App from './App.jsx'

import './index.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error(
    'SUE application root element was not found.'
  )
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider
        enableSessionChecks={true}
        enableCrossTabSync={true}
      >
        <CartProvider>
          <WebsiteSettingsProvider>
            <App />
          </WebsiteSettingsProvider>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)

