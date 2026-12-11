
/* =========================================================
   SUE — Books, Wellness & Growth
   Main Application Component
   File: src/App.jsx
   ========================================================= */

import AppRoutes from './routes/AppRoutes.jsx'

import './App.css'

/* =========================================================
   APPLICATION
   ========================================================= */

function App() {
  return (
    <div className="app sue-app">
      <a
        href="#main-content"
        className="skip-link"
      >
        Skip to main content
      </a>

      <AppRoutes />
    </div>
  )
}

export default App
