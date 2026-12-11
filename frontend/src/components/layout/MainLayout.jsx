import RoutePageBanner from './RoutePageBanner.jsx'
import EditorialImageReliability from './EditorialImageReliability.jsx'
import CinematicCommerceMotion from './CinematicCommerceMotion.jsx'
import CinematicInformationMotion from './CinematicInformationMotion.jsx'
import CinematicJournalMotion from '../blog/CinematicJournalMotion.jsx'
import CinematicMotion from './CinematicMotion.jsx'
import './CinematicLayout.css'

import {
    useEffect,
    useRef,
} from 'react'

import {
    Outlet,
    useLocation,
    matchPath,
} from 'react-router-dom'

import Header from './Header.jsx'
import Footer from './Footer.jsx'

import CartDrawer from '../cart/CartDrawer.jsx'

import { useCart } from '../../hooks/useCart.js'

import './MainLayout.css'
import '../../pages/information/EditorialFinish.css'

/* =========================================================
   APPLICATION CONFIGURATION
   ========================================================= */

const SITE_NAME = 'SUE'

const DEFAULT_TITLE =
    'SUE | Books, Wellness & Growth'

const ROUTE_TITLES = [
    { path: '/', title: DEFAULT_TITLE },
    { path: '/books', title: 'Books' },
    { path: '/books/:slug', title: 'Book Details' },
    { path: '/programs', title: 'Wellness Programs' },
    { path: '/programs/:slug', title: 'Program Details' },
    { path: '/programs/:slug/register', title: 'Program Registration' },
    { path: '/blog', title: 'Blog' },
    { path: '/blog/:slug', title: 'Article' },
    { path: '/about', title: 'About Us' },
    { path: '/contact', title: 'Contact Us' },
    { path: '/cart', title: 'Shopping Bag' },
    { path: '/checkout', title: 'Checkout' },
    { path: '/checkout/success', title: 'Order Confirmation' },
    { path: '/login', title: 'Sign In' },
    { path: '/register', title: 'Create Account' },
    { path: '/forgot-password', title: 'Forgot Password' },
    { path: '/reset-password', title: 'Reset Password' },
    { path: '/account', title: 'My Account' },
    { path: '/account/orders', title: 'My Orders' },
    { path: '/account/programs', title: 'My Programs' },
    { path: '/faq', title: 'Frequently Asked Questions' },
    { path: '/delivery-returns', title: 'Delivery & Returns' },
    { path: '/privacy-policy', title: 'Privacy Policy' },
    { path: '/terms', title: 'Terms & Conditions' },
]

/* =========================================================
   ROUTE HELPERS
   ========================================================= */

function normalizePathname(pathname) {
    const normalized = String(pathname || '/')
        .replace(/\/+$/, '')

    return normalized || '/'
}

function resolvePageTitle(pathname) {
    const normalizedPath =
        normalizePathname(pathname)

    const route = ROUTE_TITLES.find(
        ({ path }) =>
            matchPath(
                {
                    path,
                    end: true,
                },
                normalizedPath
            )
    )

    if (!route) {
        return `Page Not Found | ${SITE_NAME}`
    }

    if (normalizedPath === '/') {
        return DEFAULT_TITLE
    }

    return `${route.title} | ${SITE_NAME}`
}

function normalizeCartCount(value) {
    const count = Number(value)

    return Number.isFinite(count)
        ? Math.max(0, Math.floor(count))
        : 0
}

/* =========================================================
   ROUTE LIFECYCLE
   ========================================================= */

function RouteLifecycle({
    mainRef,
    onRouteChange,
}) {
    const location = useLocation()

    const previousPathRef = useRef(null)

    const {
        pathname,
        hash,
    } = location

    useEffect(() => {
        const previousPath =
            previousPathRef.current

        const isInitialNavigation =
            previousPath === null

        const hasPathChanged =
            previousPath !== pathname

        previousPathRef.current = pathname

        if (!hasPathChanged) {
            return undefined
        }

        if (
            !isInitialNavigation &&
            typeof onRouteChange === 'function'
        ) {
            onRouteChange()
        }

        if (!hash) {
            window.scrollTo({
                top: 0,
                left: 0,
                behavior: 'instant',
            })
        }

        if (
            !isInitialNavigation &&
            !hash
        ) {
            mainRef.current?.focus({
                preventScroll: true,
            })
        }

        return undefined
    }, [
        pathname,
        hash,
        mainRef,
        onRouteChange,
    ])

    useEffect(() => {
        if (!hash) {
            return undefined
        }

        let elementId

        try {
            elementId = decodeURIComponent(
                hash.slice(1)
            )
        } catch {
            elementId = hash.slice(1)
        }

        const frame = window.requestAnimationFrame(
            () => {
                const target =
                    document.getElementById(
                        elementId
                    )

                target?.scrollIntoView({
                    behavior: 'instant',
                    block: 'start',
                })
            }
        )

        return () => {
            window.cancelAnimationFrame(frame)
        }
    }, [pathname, hash])

    useEffect(() => {
        const title =
            resolvePageTitle(pathname)

        // Individual pages may supply more specific SEO titles.
        if (
            !document.title ||
            document.title === SITE_NAME ||
            !document.title.includes(SITE_NAME)
        ) {
            document.title = title
        }
    }, [pathname])

    return null
}

/* =========================================================
   GLOBAL PORTALS
   ========================================================= */

function GlobalPortalRoots() {
    return (
        <>
            <div id="modal-root" />

            <div id="drawer-root" />

            <div
                id="toast-root"
                aria-live="polite"
                aria-atomic="false"
            />
        </>
    )
}

/* =========================================================
   MAIN LAYOUT
   ========================================================= */

export default function MainLayout({
    children,
    customer = null,
    headerProps = {},
    footerProps = {},
    showHeader = true,
    showFooter = true,
    showCartDrawer = true,
    className = '',
}) {
    const mainRef = useRef(null)

    const cart = useCart()

    const cartCount = normalizeCartCount(
        cart.cartCount ??
        cart.itemCount ??
        cart.totalItems ??
        0
    )

    const isCartOpen = Boolean(
        cart.isDrawerOpen ??
        cart.isCartOpen ??
        false
    )

    const openCart =
        cart.openCart ??
        cart.openCartDrawer

    const closeCart =
        cart.closeCart ??
        cart.closeCartDrawer

    const layoutClassName = [
        'sue-main-layout',
        'sue-cinematic-layout',
        className,
    ]
        .filter(Boolean)
        .join(' ')

    return (
        <div className={layoutClassName}>
            <a className="sue-v2-skip-link" href="#main-content">
                Skip to main content
            </a>

            <RouteLifecycle
                mainRef={mainRef}
                onRouteChange={closeCart}
            />

            <CinematicMotion mainRef={mainRef} suspended={isCartOpen} />
            <CinematicJournalMotion
                mainRef={mainRef}
                suspended={isCartOpen}
            />
            <CinematicInformationMotion
                mainRef={mainRef}
                suspended={isCartOpen}
            />
            <CinematicCommerceMotion
                mainRef={mainRef}
                suspended={isCartOpen}
            />
            <EditorialImageReliability />

            {showHeader && (
                <Header
                    {...headerProps}
                    customer={customer}
                    cartCount={cartCount}
                    onCartClick={
                        showCartDrawer
                            ? openCart
                            : undefined
                    }
                />
            )}

            <main
                ref={mainRef}
                id="main-content"
                className="sue-main-layout-content"
                tabIndex={-1}
            >
                <RoutePageBanner mainRef={mainRef} />
                {children ?? <Outlet />}
            </main>

            {showFooter && (
                <Footer {...footerProps} />
            )}

            <GlobalPortalRoots />

            {showCartDrawer && (
                <CartDrawer
                    isOpen={isCartOpen}
                    onClose={closeCart}
                />
            )}

        </div>
    )
}

