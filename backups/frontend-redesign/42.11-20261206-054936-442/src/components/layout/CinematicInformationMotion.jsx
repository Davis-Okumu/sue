import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import './CinematicInformation.css'

const SELECTORS = {"about":{"hero":[".sue-about-hero"],"sections":[".sue-about-section",".sue-about-story",".sue-about-values"],"media":[".sue-about-founder-image",".sue-about-hero-image",".sue-about-image",".sue-about-offering-image",".sue-about-story-image",".sue-about-team-image"],"cards":[".sue-about-offering-card",".sue-about-purpose-card",".sue-about-team-card",".sue-about-value-card"]},"contact":{"hero":[".sue-contact-hero",".sue-v2-info-photo-hero"],"sections":[],"media":[".sue-v2-info-contact-photo"],"cards":[".sue-contact-form-panel",".sue-contact-panel",".sue-contact-quick-card"]},"support":{"hero":[".sue-support-hero",".sue-v2-info-photo-hero"],"sections":[".sue-support-articles-section"],"media":[".sue-v2-info-contact-photo"],"cards":[".sue-support-category-card",".sue-support-contact-card",".sue-support-highlight-card",".sue-support-quick-card"]},"faq":{"hero":[".sue-faq-hero",".sue-v2-info-document-hero"],"sections":[],"media":[],"cards":[".sue-faq-category-panel",".sue-v2-info-search-panel"]},"delivery":{"hero":[".sue-dr-hero",".sue-v2-info-document-hero"],"sections":[],"media":[],"cards":[".sue-dr-coverage-card",".sue-dr-method-card",".sue-dr-navigation-panel",".sue-dr-panel",".sue-dr-policy-card"]},"privacy":{"hero":[".sue-privacy-hero",".sue-v2-info-document-hero"],"sections":[".sue-privacy-section"],"media":[],"cards":[".sue-privacy-navigation-panel"]},"terms":{"hero":[".sue-terms-hero",".sue-v2-info-document-hero"],"sections":[".sue-terms-section"],"media":[],"cards":[".sue-terms-navigation-panel"]},"newsletter":{"hero":[],"sections":[],"media":[".sue-v2-letter-photo"],"cards":[".sue-newsletter-action-card"]},"not-found":{"hero":[".sue-not-found-hero"],"sections":[".sue-not-found-navigation-section",".sue-not-found-search-section"],"media":[".sue-v2-recovery-photo"],"cards":[".sue-not-found-destination-card",".sue-not-found-search-panel"]}}

const ROUTE_VARIANTS = new Map([
    ['about', 'about'],
    ['about-us', 'about'],
    ['contact', 'contact'],
    ['contact-us', 'contact'],
    ['support', 'support'],
    ['faq', 'faq'],
    ['faqs', 'faq'],
    ['frequently-asked-questions', 'faq'],
    ['delivery', 'delivery'],
    ['delivery-returns', 'delivery'],
    ['delivery-and-returns', 'delivery'],
    ['shipping-and-returns', 'delivery'],
    ['privacy', 'privacy'],
    ['privacy-policy', 'privacy'],
    ['terms', 'terms'],
    ['terms-and-conditions', 'terms'],
    ['terms-of-service', 'terms'],
    ['newsletter', 'newsletter'],
    ['404', 'not-found'],
])

const ROLES = [
    ['hero', 'hero'],
    ['media', 'media'],
    ['cards', 'card'],
    ['sections', 'section'],
]

function identifyVariant(root, pathname) {
    const segments = pathname
        .toLowerCase()
        .split('/')
        .filter(Boolean)

    const routeVariant = ROUTE_VARIANTS.get(segments[0])

    if (routeVariant) {
        return routeVariant
    }

    const notFound = SELECTORS['not-found']

    if (notFound?.hero?.length) {
        if (root.querySelector(notFound.hero.join(','))) {
            return 'not-found'
        }
    }

    return null
}

export default function CinematicInformationMotion({
    mainRef,
    suspended = false,
}) {
    const { pathname } = useLocation()

    useEffect(() => {
        const root = mainRef?.current

        if (!root) return undefined

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        )

        const finePointer = window.matchMedia(
            '(hover: hover) and (pointer: fine)'
        )

        const marked = new Set()
        const observed = new WeakSet()
        const animations = new Set()

        let activeImage = null
        let activeMedia = null
        let pointerFrame = 0
        let discoveryFrame = 0
        let pointerX = 0
        let pointerY = 0
        let currentVariant = null

        const resetImage = () => {
            if (activeImage) {
                activeImage.style.removeProperty(
                    '--information-x'
                )

                activeImage.style.removeProperty(
                    '--information-y'
                )

                activeImage.removeAttribute(
                    'data-sue-info-motion'
                )
            }

            activeImage = null
            activeMedia = null
        }

        const cancelAnimations = () => {
            animations.forEach(animation => animation.cancel())
            animations.clear()
        }

        const observer =
            typeof IntersectionObserver !== 'undefined'
                ? new IntersectionObserver(
                    entries => {
                        entries.forEach(entry => {
                            if (!entry.isIntersecting) return

                            observer.unobserve(entry.target)

                            if (
                                suspended
                                || reducedMotion.matches
                                || entry.target.contains(
                                    document.activeElement
                                )
                                || typeof entry.target.animate
                                    !== 'function'
                            ) {
                                return
                            }

                            const animation = entry.target.animate(
                                [
                                    {
                                        opacity: .88,
                                        translate: '0 8px',
                                    },
                                    {
                                        opacity: 1,
                                        translate: '0 0',
                                    },
                                ],
                                {
                                    duration: 460,
                                    easing: 'cubic-bezier(.22,1,.36,1)',
                                }
                            )

                            animations.add(animation)

                            animation.finished
                                .catch(() => {})
                                .finally(() => {
                                    animations.delete(animation)
                                })
                        })
                    },
                    { threshold: .12 }
                )
                : null

        const clearMarkers = () => {
            marked.forEach(element => {
                element.removeAttribute(
                    'data-sue-info-role'
                )

                observer?.unobserve(element)
            })

            marked.clear()
        }

        const discover = () => {
            discoveryFrame = 0

            const variant = identifyVariant(root, pathname)

            if (variant !== currentVariant) {
                resetImage()
                cancelAnimations()
                clearMarkers()
                currentVariant = variant
            }

            if (!variant) {
                root.removeAttribute(
                    'data-sue-information'
                )

                return
            }

            root.setAttribute(
                'data-sue-information',
                variant
            )

            const configuration = SELECTORS[variant]

            if (!configuration) return

            marked.forEach(element => {
                if (!root.contains(element)) {
                    observer?.unobserve(element)
                    marked.delete(element)
                }
            })

            ROLES.forEach(([key, role]) => {
                const selectors = configuration[key]

                if (!selectors?.length) return

                root.querySelectorAll(selectors.join(','))
                    .forEach(element => {
                        if (
                            element.matches(
                                'img, input, textarea, select, button, a, label'
                            )
                            || marked.has(element)
                        ) {
                            return
                        }

                        element.setAttribute(
                            'data-sue-info-role',
                            role
                        )

                        marked.add(element)

                        if (
                            !suspended
                            && !observed.has(element)
                            && (role === 'section' || role === 'card')
                            && !element.closest('form')
                            && !element.querySelector(
                                'form, input, select, textarea, button'
                            )
                        ) {
                            observed.add(element)
                            observer?.observe(element)
                        }
                    })
            })
        }

        const scheduleDiscovery = () => {
            if (!discoveryFrame) {
                discoveryFrame = window.requestAnimationFrame(
                    discover
                )
            }
        }

        const updatePointer = () => {
            pointerFrame = 0

            if (
                !activeImage
                || !activeMedia
                || !activeImage.isConnected
                || suspended
                || reducedMotion.matches
                || !finePointer.matches
            ) {
                resetImage()
                return
            }

            const bounds = activeMedia.getBoundingClientRect()

            if (!bounds.width || !bounds.height) return

            const x = Math.max(
                -1,
                Math.min(
                    1,
                    ((pointerX - bounds.left) / bounds.width - .5) * 2
                )
            )

            const y = Math.max(
                -1,
                Math.min(
                    1,
                    ((pointerY - bounds.top) / bounds.height - .5) * 2
                )
            )

            activeImage.style.setProperty(
                '--information-x',
                `${x * 3}px`
            )

            activeImage.style.setProperty(
                '--information-y',
                `${y * 3}px`
            )

            activeImage.setAttribute(
                'data-sue-info-motion',
                'active'
            )
        }

        const handlePointer = event => {
            if (
                suspended
                || reducedMotion.matches
                || !finePointer.matches
                || event.pointerType !== 'mouse'
                || !(event.target instanceof Element)
            ) {
                resetImage()
                return
            }

            const media = event.target.closest(
                '[data-sue-info-role="media"]'
            )

            if (!media || !root.contains(media)) {
                resetImage()
                return
            }

            const image = media.querySelector('img')

            if (!image || !image.complete || !image.naturalWidth) {
                resetImage()
                return
            }

            if (activeImage !== image) {
                resetImage()
                activeImage = image
                activeMedia = media
            }

            pointerX = event.clientX
            pointerY = event.clientY

            if (!pointerFrame) {
                pointerFrame = window.requestAnimationFrame(
                    updatePointer
                )
            }
        }

        const mutationObserver =
            typeof MutationObserver !== 'undefined'
                ? new MutationObserver(scheduleDiscovery)
                : null

        mutationObserver?.observe(root, {
            childList: true,
            subtree: true,
        })

        const preferenceChanged = () => {
            resetImage()

            if (reducedMotion.matches) {
                cancelAnimations()
            }
        }

        root.addEventListener(
            'pointermove',
            handlePointer,
            { passive: true }
        )

        root.addEventListener(
            'pointerleave',
            resetImage
        )

        reducedMotion.addEventListener?.(
            'change',
            preferenceChanged
        )

        finePointer.addEventListener?.(
            'change',
            preferenceChanged
        )

        discover()

        return () => {
            root.removeEventListener(
                'pointermove',
                handlePointer
            )

            root.removeEventListener(
                'pointerleave',
                resetImage
            )

            reducedMotion.removeEventListener?.(
                'change',
                preferenceChanged
            )

            finePointer.removeEventListener?.(
                'change',
                preferenceChanged
            )

            mutationObserver?.disconnect()
            observer?.disconnect()

            if (pointerFrame) {
                window.cancelAnimationFrame(pointerFrame)
            }

            if (discoveryFrame) {
                window.cancelAnimationFrame(discoveryFrame)
            }

            cancelAnimations()
            resetImage()
            clearMarkers()

            root.removeAttribute(
                'data-sue-information'
            )
        }
    }, [mainRef, pathname, suspended])

    return null
}