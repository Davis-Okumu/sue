import {
    Navigate,
    Outlet,
    useLocation,
} from 'react-router-dom'

import {
    NAVIGATION_ITEMS,
} from '../../config/navigation.config.js'

import { useAdminAuth } from './useAdminAuth.js'

import AuthStatusPage from './AuthStatusPage.jsx'

function getSafeReturnPath(from) {
    const pathname = from?.pathname

    if (
        typeof pathname !== 'string' ||
        !pathname.startsWith('/') ||
        pathname.startsWith('//') ||
        /[\\\u0000-\u0020?#]/.test(pathname)
    ) {
        return '/'
    }

    const allowed = NAVIGATION_ITEMS.some((item) => (
        pathname === item.path
    ))

    if (!allowed) {
        return '/'
    }

    const search =
        typeof from.search === 'string' &&
        from.search.startsWith('?')
            ? from.search
            : ''

    const hash =
        typeof from.hash === 'string' &&
        from.hash.startsWith('#')
            ? from.hash
            : ''

    return `${pathname}${search}${hash}`
}

export function GuestRoute() {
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

    if (isAuthenticated) {
        return (
            <Navigate
                to={getSafeReturnPath(
                    location.state?.from,
                )}
                replace
            />
        )
    }

    return <Outlet />
}

export default GuestRoute
