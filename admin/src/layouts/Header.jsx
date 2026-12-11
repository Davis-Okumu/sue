import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Menu,
    PanelLeft,
    ChevronDown,
    ChevronRight,
    UserRound,
    LogOut,
} from 'lucide-react'

import {
    Link,
    useLocation,
} from 'react-router-dom'

import {
    NAVIGATION_ITEMS,
} from '../config/navigation.config.js'

import {
    useAdminAuth,
} from '../features/auth/useAdminAuth.js'

import './Header.css'

export default function Header({
    mobile = false,
    navigationOpen = false,
    onToggleNavigation,
}) {
    const { admin, logout, busy } = useAdminAuth()
    const location = useLocation()

    const [menuOpen, setMenuOpen] = useState(false)
    const [signingOut, setSigningOut] = useState(false)
    const [error, setError] = useState('')

    const menuRef = useRef(null)
    const triggerRef = useRef(null)
    const logoutPendingRef = useRef(false)

    const current = [...NAVIGATION_ITEMS]
        .sort((a, b) => b.path.length - a.path.length)
        .find((item) =>
            item.path === location.pathname ||
            (
                item.path !== '/' &&
                location.pathname.startsWith(`${item.path}/`)
            ),
        )

    const pageTitle = current?.label ?? 'Page not found'

    const fullName = [
        admin?.firstName,
        admin?.lastName,
    ].filter(Boolean).join(' ') || 'Administrator'

    const initials = [
        admin?.firstName?.charAt(0),
        admin?.lastName?.charAt(0),
    ].filter(Boolean).join('').toUpperCase() || 'A'

    useEffect(() => {
        if (!menuOpen) {
            return undefined
        }

        function handleOutside(event) {
            if (!menuRef.current?.contains(event.target)) {
                setMenuOpen(false)
            }
        }

        function handleEscape(event) {
            if (event.key === 'Escape') {
                setMenuOpen(false)
                triggerRef.current?.focus()
            }
        }

        document.addEventListener('pointerdown', handleOutside)
        document.addEventListener('keydown', handleEscape)

        return () => {
            document.removeEventListener(
                'pointerdown',
                handleOutside,
            )

            document.removeEventListener(
                'keydown',
                handleEscape,
            )
        }
    }, [menuOpen])

    async function handleLogout() {
        if (logoutPendingRef.current || busy) {
            return
        }

        logoutPendingRef.current = true

        setSigningOut(true)
        setError('')

        try {
            const result = await logout()

            if (result?.warning) {
                console.warn(
                    'Local sign-out completed; server revocation was not confirmed.',
                )
            }
        } catch {
            setError('Unable to sign out. Please try again.')
        } finally {
            logoutPendingRef.current = false
            setSigningOut(false)
        }
    }

    return (
        <header className="admin-header">
            <div className="admin-header-left">
                <button
                    type="button"
                    className="header-navigation-toggle"
                    aria-label="Toggle navigation"
                    aria-controls={
                        !mobile || navigationOpen
                            ? 'admin-sidebar'
                            : undefined
                    }
                    aria-expanded={navigationOpen}
                    onClick={onToggleNavigation}
                >
                    {mobile
                        ? <Menu size={22} />
                        : <PanelLeft size={21} />}
                </button>

                <nav
                    className="header-breadcrumb"
                    aria-label="Breadcrumb"
                >
                    <Link to="/">Administration</Link>

                    <ChevronRight
                        size={14}
                        aria-hidden="true"
                    />

                    <span aria-current="page">
                        {pageTitle}
                    </span>
                </nav>
            </div>

            <div
                className="header-account"
                ref={menuRef}
            >
                <button
                    ref={triggerRef}
                    type="button"
                    className="header-account-trigger"
                    aria-label="Administrator account"
                    aria-expanded={menuOpen}
                    aria-controls={
                        menuOpen
                            ? 'admin-account-panel'
                            : undefined
                    }
                    onClick={() =>
                        setMenuOpen((previous) => !previous)
                    }
                >
                    <span className="header-avatar">
                        {initials}
                    </span>

                    <span className="header-account-copy">
                        <strong>{fullName}</strong>
                        <small>Administrator</small>
                    </span>

                    <ChevronDown
                        size={16}
                        aria-hidden="true"
                    />
                </button>

                {menuOpen && (
                    <div
                        id="admin-account-panel"
                        className="header-account-menu"
                    >
                        <div className="header-account-details">
                            <strong>{fullName}</strong>
                            <small>{admin?.email}</small>
                        </div>

                        <Link
                            to="/account"
                            className="header-menu-item"
                            onClick={() => setMenuOpen(false)}
                        >
                            <UserRound size={17} />
                            My account
                        </Link>

                        <button
                            type="button"
                            className="header-menu-item header-signout"
                            disabled={busy || signingOut}
                            onClick={handleLogout}
                        >
                            <LogOut size={17} />

                            {signingOut
                                ? 'Signing out...'
                                : 'Sign out'}
                        </button>

                        {error && (
                            <p
                                role="alert"
                                className="header-menu-error"
                            >
                                {error}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </header>
    )
}
