import {
    BrowserRouter,
} from 'react-router-dom'

import {
    AuthProvider,
} from './features/auth/AuthProvider.jsx'

import AppRoutes from './routes/AppRoutes.jsx'

import './App.css'

function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <AppRoutes />
            </AuthProvider>
        </BrowserRouter>
    )
}

export default App
