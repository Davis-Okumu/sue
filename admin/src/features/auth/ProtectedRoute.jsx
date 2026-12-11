import {
    Navigate,
    Outlet,
    useLocation,
} from 'react-router-dom'

import { useAdminAuth } from './useAdminAuth.js'

import AuthStatusPage from './AuthStatusPage.jsx'

export function ProtectedRoute() {
    const {
        isAuthenticated,
        isInitializing,
        isUnavailable,
    } = useAdminAuth()

    const location = useLocation()

    if (isInitializing) {
        return <AuthStatusPage mode="loading" />
    }

    if (isUnavailable) {
        return <AuthStatusPage mode="unavailable" />
    }

    if (!isAuthenticated) {
        return (
            <Navigate
                to="/login"
                replace
                state={{
                    from: {
                        pathname: location.pathname,
                        search: location.search,
                        hash: location.hash,
                    },
                }}
            />
        )
    }

    return <Outlet />
}

export default ProtectedRoute
