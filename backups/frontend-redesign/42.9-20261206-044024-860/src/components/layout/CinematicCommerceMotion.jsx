import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import './CinematicCommerce.css'

const SELECTORS = {"cart":{"group":"commerce","roots":[".sue-cart-page"],"heroes":[".sue-cart-page-header",".sue-cart-page-heading",".sue-v2-cart-hero"],"panels":[".sue-cart-information-card",".sue-cart-items-panel",".sue-cart-order-summary",".sue-cart-summary-panel"],"media":[".sue-cart-recommendation-cover",".sue-cart-skeleton-cover",".sue-v2-cart-hero-photo"],"navigation":[".sue-cart-sidebar"],"items":[]},"drawer":{"group":"commerce","roots":[".sue-cart-drawer"],"heroes":[],"panels":[".sue-cart-drawer-summary"],"media":[],"navigation":[],"items":[]},"checkout":{"group":"commerce","roots":[".sue-checkout-page"],"heroes":[],"panels":[".sue-checkout-order-summary",".sue-checkout-panel"],"media":[],"navigation":[],"items":[]},"order-success":{"group":"commerce","roots":[".sue-order-success-page"],"heroes":[".sue-order-success-hero"],"panels":[".sue-order-success-panel"],"media":[".sue-order-success-book-image"],"navigation":[".sue-order-success-sidebar"],"items":[]},"login":{"group":"authentication","roots":[".sue-login-page"],"heroes":[],"panels":[".sue-login-card",".sue-v2-auth-card"],"media":[".sue-login-brand-image",".sue-v2-auth-photo"],"navigation":[],"items":[]},"register":{"group":"authentication","roots":[".sue-register-page"],"heroes":[],"panels":[".sue-register-card",".sue-v2-auth-card"],"media":[".sue-register-brand-image",".sue-v2-auth-photo"],"navigation":[],"items":[]},"forgot-password":{"group":"authentication","roots":[".sue-forgot-page"],"heroes":[],"panels":[".sue-forgot-card",".sue-v2-auth-card"],"media":[".sue-forgot-brand-image",".sue-v2-auth-photo"],"navigation":[],"items":[]},"reset-password":{"group":"authentication","roots":[".sue-reset-page"],"heroes":[],"panels":[".sue-reset-card",".sue-v2-auth-card"],"media":[".sue-reset-brand-image",".sue-v2-auth-photo"],"navigation":[],"items":[]},"account":{"group":"customer","roots":[".sue-account-page"],"heroes":[".sue-account-page-header"],"panels":[".sue-account-panel",".sue-account-quick-card",".sue-account-unavailable-card"],"media":[".sue-v2-account-welcome-photo"],"navigation":[".sue-account-navigation",".sue-account-sidebar",".sue-v2-account-navigation"],"items":[]},"orders":{"group":"customer","roots":[".sue-orders-page"],"heroes":[],"panels":[".sue-orders-card",".sue-orders-filter-panel"],"media":[".sue-orders-book-image",".sue-v2-orders-photo"],"navigation":[".sue-orders-page-navigation"],"items":[]},"order-details":{"group":"customer","roots":[".sue-order-details-page"],"heroes":[],"panels":[".sue-order-details-panel",".sue-order-summary"],"media":[".sue-order-details-book-image"],"navigation":[".sue-order-details-sidebar"],"items":[]},"my-programs":{"group":"customer","roots":[".sue-my-programs-page"],"heroes":[".sue-my-programs-hero"],"panels":[".sue-my-programs-card",".sue-my-programs-summary",".sue-my-programs-summary-card"],"media":[".sue-my-programs-card-image",".sue-my-programs-card-media",".sue-my-programs-skeleton-image",".sue-v2-programs-photo"],"navigation":[],"items":[]}}

const ROLES = [
    ['heroes', 'hero'],
    ['media', 'media'],
    ['navigation', 'navigation'],
    ['items', 'item'],
    ['panels', 'panel'],
]

const PAGE_VARIANTS = [
    'order-details',
    'order-success',
    'forgot-password',
    'reset-password',
    'my-programs',
    'checkout',
    'register',
    'login',
    'orders',
    'account',
    'cart',
]

function findVariant(root, pathname) {
    const segments = pathname
        .toLowerCase()
        .split('/')
        .filter(Boolean)

    const first = segments[0]
    const last = segments[segments.length - 1]

    if (
        first === 'checkout'
        && ['success', 'confirmation'].includes(last)
    ) {
        return 'order-success'
    }

    if (first === 'account') {
        if (
            segments[1] === 'orders'
            && segments.length > 2
        ) {
            return 'order-details'
        }

        if (segments[1] === 'orders') {
            return 'orders'
        }

        if (
            ['programs', 'programmes', 'my-programs']
                .includes(segments[1])
        ) {
            return 'my-programs'
        }
    }

    for (const variant of PAGE_VARIANTS) {
        const selectors = SELECTORS[variant]?.roots

        if (
            selectors?.length
            && root.querySelector(selectors.join(','))
        ) {
            return variant
        }
    }

    if (PAGE_VARIANTS.includes(last)) {
        return last
    }

    if (PAGE_VARIANTS.includes(first)) {
        return first
    }

    return null
}

function markRoles(root, configuration, markers) {
    if (!configuration) return

    ROLES.forEach(([key, role]) => {
        const selectors = configuration[key]

        if (!selectors?.length) return

        root.querySelectorAll(selectors.join(','))
            .forEach(element => {
                if (
                    markers.has(element)
                    || element.matches(
                        'input, textarea, select, button, a, label, img'
                    )
                    || element.matches(
                        '[role="alert"], [role="status"], [aria-live]'
                    )
                ) {
                    return
                }

                element.setAttribute(
                    'data-sue-commerce-role',
                    role
                )

                markers.add(element)
            })
    })
}

function clearMarkers(markers) {
    markers.forEach(element => {
        element.removeAttribute(
            'data-sue-commerce-role'
        )
    })

    markers.clear()
}

export default function CinematicCommerceMotion({
    mainRef,
    suspended = false,
}) {
    const { pathname } = useLocation()

    useEffect(() => {
        const root = mainRef?.current

        if (!root) return undefined

        const pageMarkers = new Set()
        const drawerMarkers = new Set()

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        )

        let currentVariant = null
        let activeDrawer = null
        let discoveryFrame = 0
        let completionAnimation = null
        let completionAnimated = false

        const clearDrawer = () => {
            clearMarkers(drawerMarkers)

            activeDrawer?.removeAttribute(
                'data-sue-commerce-drawer'
            )

            activeDrawer = null
        }

        const discoverDrawer = () => {
            const selectors = SELECTORS.drawer?.roots

            if (!selectors?.length) return

            const drawer = document.querySelector(
                selectors.join(',')
            )

            if (drawer !== activeDrawer) {
                clearDrawer()
                activeDrawer = drawer
            }

            if (!activeDrawer) return

            activeDrawer.setAttribute(
                'data-sue-commerce-drawer',
                'true'
            )

            drawerMarkers.forEach(element => {
                if (!activeDrawer.contains(element)) {
                    element.removeAttribute(
                        'data-sue-commerce-role'
                    )

                    drawerMarkers.delete(element)
                }
            })

            markRoles(
                activeDrawer,
                SELECTORS.drawer,
                drawerMarkers
            )
        }

        const animateCompletion = () => {
            if (
                currentVariant !== 'order-success'
                || completionAnimated
                || suspended
                || reducedMotion.matches
            ) {
                return
            }

            const heading = root.querySelector('h1')

            if (
                !heading
                || typeof heading.animate !== 'function'
            ) {
                return
            }

            completionAnimated = true

            completionAnimation = heading.animate(
                [
                    {
                        opacity: .88,
                        translate: '0 6px',
                    },
                    {
                        opacity: 1,
                        translate: '0 0',
                    },
                ],
                {
                    duration: 420,
                    easing: 'cubic-bezier(.22,1,.36,1)',
                }
            )
        }

        const discover = () => {
            discoveryFrame = 0

            const variant = findVariant(root, pathname)

            if (variant !== currentVariant) {
                clearMarkers(pageMarkers)

                completionAnimation?.cancel()
                completionAnimation = null
                completionAnimated = false

                currentVariant = variant
            }

            if (!variant) {
                root.removeAttribute('data-sue-commerce')
                root.removeAttribute('data-sue-commerce-group')
            }
            else {
                const configuration = SELECTORS[variant]

                if (configuration) {
                    root.setAttribute(
                        'data-sue-commerce',
                        variant
                    )

                    root.setAttribute(
                        'data-sue-commerce-group',
                        configuration.group
                    )

                    pageMarkers.forEach(element => {
                        if (!root.contains(element)) {
                            element.removeAttribute(
                                'data-sue-commerce-role'
                            )

                            pageMarkers.delete(element)
                        }
                    })

                    markRoles(
                        root,
                        configuration,
                        pageMarkers
                    )

                    animateCompletion()
                }
            }

            discoverDrawer()
        }

        const scheduleDiscovery = () => {
            if (!discoveryFrame) {
                discoveryFrame = window.requestAnimationFrame(
                    discover
                )
            }
        }

        const pageObserver =
            typeof MutationObserver !== 'undefined'
                ? new MutationObserver(scheduleDiscovery)
                : null

        pageObserver?.observe(root, {
            childList: true,
            subtree: true,
        })

        const portalObserver =
            typeof MutationObserver !== 'undefined'
                ? new MutationObserver(scheduleDiscovery)
                : null

        if (suspended && document.body) {
            portalObserver?.observe(document.body, {
                childList: true,
                subtree: true,
            })
        }

        const preferenceChanged = () => {
            if (reducedMotion.matches) {
                completionAnimation?.cancel()
                completionAnimation = null
            }
        }

        reducedMotion.addEventListener?.(
            'change',
            preferenceChanged
        )

        discover()

        return () => {
            pageObserver?.disconnect()
            portalObserver?.disconnect()

            reducedMotion.removeEventListener?.(
                'change',
                preferenceChanged
            )

            if (discoveryFrame) {
                window.cancelAnimationFrame(
                    discoveryFrame
                )
            }

            completionAnimation?.cancel()

            clearMarkers(pageMarkers)
            clearDrawer()

            root.removeAttribute('data-sue-commerce')
            root.removeAttribute('data-sue-commerce-group')
        }
    }, [mainRef, pathname, suspended])

    return null
}