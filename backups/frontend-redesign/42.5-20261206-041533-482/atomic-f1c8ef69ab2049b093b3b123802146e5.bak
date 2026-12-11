import { useEffect, useRef } from 'react'

import './CinematicBookMotion.css'
import './CinematicBooks.css'

const COVER_SELECTOR = [
    '.book-card img',
    '.book-card-image img',
    '.book-card-cover img',
    '.book-cover img',
    '.book-details-image img',
    '.book-details-cover img',
    '.book-detail-image img',
    '.book-detail-cover img',
    '[class*="book-card"] img',
    '[class*="book-cover"] img',
].join(',')

const REVEAL_SELECTOR = [
    '.book-card',
    '.book-details-content',
    '.book-detail-content',
    '.book-details-information',
    '.book-details-related',
    '.related-books',
].join(',')

export default function CinematicBookMotion({
    children,
    variant = 'catalogue',
}) {
    const rootRef = useRef(null)

    useEffect(() => {
        const root = rootRef.current

        if (!root) return undefined

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        )

        const finePointer = window.matchMedia(
            '(hover: hover) and (pointer: fine)'
        )

        let activeImage = null
        let frame = 0
        let pointerX = 0
        let pointerY = 0

        const observed = new WeakSet()
        const animations = new Set()

        const resetImage = () => {
            if (activeImage) {
                activeImage.style.removeProperty('--book-motion-x')
                activeImage.style.removeProperty('--book-motion-y')
                activeImage.removeAttribute('data-book-motion')
            }

            activeImage = null
        }

        const updatePointer = () => {
            frame = 0

            if (!activeImage || reducedMotion.matches) {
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
                '--book-motion-x',
                `${x * 4}px`
            )

            activeImage.style.setProperty(
                '--book-motion-y',
                `${y * 4}px`
            )

            activeImage.setAttribute('data-book-motion', 'active')
        }

        const handlePointer = event => {
            if (
                reducedMotion.matches ||
                !finePointer.matches ||
                event.pointerType !== 'mouse'
            ) {
                return
            }

            if (!(event.target instanceof Element)) return

            const image = event.target.closest(COVER_SELECTOR)

            if (!image || !root.contains(image)) {
                resetImage()
                return
            }

            if (activeImage !== image) {
                resetImage()
                activeImage = image
            }

            pointerX = event.clientX
            pointerY = event.clientY

            if (!frame) {
                frame = window.requestAnimationFrame(updatePointer)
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
                                reducedMotion.matches ||
                                typeof entry.target.animate !== 'function'
                            ) {
                                return
                            }

                            const animation = entry.target.animate(
                                [
                                    {
                                        opacity: .82,
                                        translate: '0 9px',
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
            root.querySelectorAll(REVEAL_SELECTOR).forEach(element => {
                if (observed.has(element)) return

                observed.add(element)
                observer?.observe(element)
            })
        }

        const mutationObserver =
            typeof MutationObserver !== 'undefined'
                ? new MutationObserver(discover)
                : null

        mutationObserver?.observe(root, {
            childList: true,
            subtree: true,
        })

        const handleMotionPreference = () => {
            if (!reducedMotion.matches) return

            resetImage()

            animations.forEach(animation => animation.cancel())
            animations.clear()
        }

        root.addEventListener('pointermove', handlePointer, {
            passive: true,
        })

        root.addEventListener('pointerleave', resetImage)

        reducedMotion.addEventListener?.(
            'change',
            handleMotionPreference
        )

        finePointer.addEventListener?.('change', resetImage)

        discover()

        return () => {
            root.removeEventListener('pointermove', handlePointer)
            root.removeEventListener('pointerleave', resetImage)

            reducedMotion.removeEventListener?.(
                'change',
                handleMotionPreference
            )

            finePointer.removeEventListener?.('change', resetImage)

            mutationObserver?.disconnect()
            observer?.disconnect()

            if (frame) {
                window.cancelAnimationFrame(frame)
            }

            animations.forEach(animation => animation.cancel())
            resetImage()
        }
    }, [])

    return (
        <div
            ref={rootRef}
            className={`sue-cinematic-books sue-cinematic-books--${variant}`}
        >
            {children}
        </div>
    )
}