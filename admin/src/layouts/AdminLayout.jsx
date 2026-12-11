import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Outlet,
    useLocation,
} from 'react-router-dom'

import Sidebar from './Sidebar.jsx'
import Header from './Header.jsx'

import './AdminLayout.css'

const MOBILE_QUERY = '(max-width: 900px)'

function getMobileState() {
    return window.matchMedia(MOBILE_QUERY).matches
}

function getCollapsedState() {
    try {
        return localStorage.getItem(
            'sue.admin.sidebar.collapsed',
        ) === 'true'
    } catch {
        return false
    }
}

export default function AdminLayout() {
    const [mobile, setMobile] = useState(getMobileState)
    const [collapsed, setCollapsed] = useState(getCollapsedState)

    const location = useLocation()
    const [openLocation, setOpenLocation] = useState(null)

    const drawerRef = useRef(null)

    const mobileOpen =
        mobile && openLocation === location.key

    useEffect(() => {
        const media = window.matchMedia(MOBILE_QUERY)

        function handleChange(event) {
            setMobile(event.matches)
            setOpenLocation(null)
        }

        media.addEventListener('change', handleChange)

        return () => {
            media.removeEventListener('change', handleChange)
        }
    }, [])

    useEffect(() => {
        try {
            localStorage.setItem(
                'sue.admin.sidebar.collapsed',
                String(collapsed),
            )
        } catch {
            // Navigation remains available without storage.
        }
    }, [collapsed])

    useEffect(() => {
        if (!mobileOpen) {
            return undefined
        }

        const previousFocus = document.activeElement
        const previousOverflow = document.body.style.overflow

        document.body.style.overflow = 'hidden'

        drawerRef.current
            ?.querySelector('button')
            ?.focus()

        function handleKey(event) {
            if (event.key === 'Escape') {
                setOpenLocation(null)
                return
            }

            if (event.key !== 'Tab') {
                return
            }

            const elements = Array.from(
                drawerRef.current?.querySelectorAll(
                    'a[href], button:not([disabled])',
                ) ?? [],
            )

            const first = elements[0]
            const last = elements[elements.length - 1]

            if (!first || !last) {
                event.preventDefault()
                return
            }

            if (!drawerRef.current?.contains(document.activeElement)) {
                event.preventDefault()
                first.focus()
                return
            }

            if (
                event.shiftKey &&
                document.activeElement === first
            ) {
                event.preventDefault()
                last.focus()
            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {
                event.preventDefault()
                first.focus()
            }
        }

        document.addEventListener('keydown', handleKey)

        return () => {
            document.body.style.overflow = previousOverflow

            document.removeEventListener('keydown', handleKey)

            if (previousFocus?.isConnected) {
                previousFocus.focus?.()
            }
        }
    }, [mobileOpen])

    function closeMobileNavigation() {
        setOpenLocation(null)
    }

    function toggleNavigation() {
        if (mobile) {
            setOpenLocation(
                mobileOpen ? null : location.key,
            )
        } else {
            setCollapsed((previous) => !previous)
        }
    }

    return (
        <div
            className={[
                'admin-layout',
                collapsed ? 'admin-layout-collapsed' : '',
            ].filter(Boolean).join(' ')}
        >
            {!mobile && (
                <div className="admin-desktop-sidebar">
                    <Sidebar
                        collapsed={collapsed}
                        onCollapse={toggleNavigation}
                    />
                </div>
            )}

            <div
                className="admin-workspace"
                inert={mobileOpen ? true : undefined}
            >
                <a
                    href="#admin-main-content"
                    className="admin-skip-link"
                >
                    Skip to main content
                </a>

                <Header
                    key={location.pathname}
                    mobile={mobile}
                    navigationOpen={
                        mobile ? mobileOpen : !collapsed
                    }
                    onToggleNavigation={toggleNavigation}
                />

                <main
                    id="admin-main-content"
                    className="admin-main-content"
                    tabIndex={-1}
                >
                    <Outlet />
                </main>
            </div>

            {mobileOpen && (
                <div className="admin-mobile-layer">
                    <div
                        className="admin-mobile-backdrop"
                        onClick={closeMobileNavigation}
                        aria-hidden="true"
                    />

                    <div
                        ref={drawerRef}
                        className="admin-mobile-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Administration navigation"
                    >
                        <Sidebar
                            mobile
                            onClose={closeMobileNavigation}
                            onNavigate={closeMobileNavigation}
                        />
                    </div>
                </div>
            )}
        </div>
    )
}
