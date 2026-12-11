import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import './CinematicJournal.css'

const JOURNAL_SELECTOR = [
    '.sue-blog-page',
    '.sue-v2-journal-page',
    '.sue-article-page',
    '.sue-v2-journal-reading-page',
].join(',')

const CARD_SELECTOR = [
    '.sue-blog-card',
    '.sue-v2-journal-card',
].join(',')

const MEDIA_SELECTOR = '.sue-blog-card-media'

export default function CinematicJournalMotion({
    mainRef,
    suspended = false,
}) {
    const { pathname } = useLocation()

    useEffect(() => {
        const root = mainRef?.current

        if (!root || suspended) {
            return undefined
        }

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        )

        const finePointer = window.matchMedia(
            '(hover: hover) and (pointer: fine)'
        )

        const observed = new WeakSet()
        const animations = new Set()

        let activeImage = null
        let pointerFrame = 0
        let discoveryFrame = 0
        let pointerX = 0
        let pointerY = 0

        const resetImage = () => {
            if (!activeImage) return

            activeImage.style.removeProperty('--sue-journal-x')
            activeImage.style.removeProperty('--sue-journal-y')

            activeImage.removeAttribute(
                'data-sue-journal-motion'
            )

            activeImage = null
        }

        const updatePointer = () => {
            pointerFrame = 0

            if (
                !activeImage
                || !activeImage.isConnected
                || reducedMotion.matches
                || !finePointer.matches
            ) {
                resetImage()
                return
            }

            const bounds = activeImage.getBoundingClientRect()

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
                '--sue-journal-x',
                `${x * 3}px`
            )

            activeImage.style.setProperty(
                '--sue-journal-y',
                `${y * 3}px`
            )

            activeImage.setAttribute(
                'data-sue-journal-motion',
                'active'
            )
        }

        const handlePointer = event => {
            if (
                reducedMotion.matches
                || !finePointer.matches
                || event.pointerType !== 'mouse'
                || !(event.target instanceof Element)
            ) {
                resetImage()
                return
            }

            const media = event.target.closest(MEDIA_SELECTOR)

            if (
                !media
                || !root.contains(media)
                || !media.closest(JOURNAL_SELECTOR)
            ) {
                resetImage()
                return
            }

            const image = media.querySelector('img')

            if (!image) {
                resetImage()
                return
            }

            if (activeImage !== image) {
                resetImage()
                activeImage = image
            }

            pointerX = event.clientX
            pointerY = event.clientY

            if (!pointerFrame) {
                pointerFrame = window.requestAnimationFrame(
                    updatePointer
                )
            }
        }

        const observer =
            typeof IntersectionObserver !== 'undefined'
                ? new IntersectionObserver(
                    entries => {
                        entries.forEach(entry => {
                            if (!entry.isIntersecting) return

                            observer.unobserve(entry.target)

                            if (
                                reducedMotion.matches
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
                                    duration: 420,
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

        const discover = () => {
            discoveryFrame = 0

            root.querySelectorAll(CARD_SELECTOR)
                .forEach(card => {
                    if (
                        !card.closest(JOURNAL_SELECTOR)
                        || observed.has(card)
                    ) {
                        return
                    }

                    observed.add(card)
                    observer?.observe(card)
                })
        }

        const scheduleDiscovery = () => {
            if (!discoveryFrame) {
                discoveryFrame = window.requestAnimationFrame(
                    discover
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
                animations.forEach(animation => animation.cancel())
                animations.clear()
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

            observer?.disconnect()
            mutationObserver?.disconnect()

            if (pointerFrame) {
                window.cancelAnimationFrame(pointerFrame)
            }

            if (discoveryFrame) {
                window.cancelAnimationFrame(discoveryFrame)
            }

            animations.forEach(animation => animation.cancel())

            resetImage()
        }
    }, [mainRef, pathname, suspended])

    return null
}