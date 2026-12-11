import { useEffect, useRef } from 'react'

import wellnessPhotography from '../../assets/images/editorial/wellness-interior.jpg'

import './CinematicWellness.css'

export default function CinematicWellness({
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

        const observed = new WeakSet()
        const animations = new Set()

        let activeImage = null
        let frame = 0
        let pointerX = 0
        let pointerY = 0

        const resetImage = () => {
            if (!activeImage) return

            activeImage.style.removeProperty('--wellness-x')
            activeImage.style.removeProperty('--wellness-y')
            activeImage.removeAttribute('data-wellness-motion')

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
                '--wellness-x',
                `${x * 3}px`
            )

            activeImage.style.setProperty(
                '--wellness-y',
                `${y * 3}px`
            )

            activeImage.setAttribute(
                'data-wellness-motion',
                'active'
            )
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

            const image = event.target.closest(
                '[data-cinematic-wellness-media] img'
            )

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
                frame = window.requestAnimationFrame(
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
                                reducedMotion.matches ||
                                typeof entry.target.animate !== 'function'
                            ) {
                                return
                            }

                            const animation = entry.target.animate(
                                [
                                    {
                                        opacity: .85,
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
            root.querySelectorAll(
                '[data-cinematic-wellness-reveal]'
            ).forEach(element => {
                if (observed.has(element)) return

                observed.add(element)
                observer?.observe(element)
            })
        }

        const mutations =
            typeof MutationObserver !== 'undefined'
                ? new MutationObserver(discover)
                : null

        mutations?.observe(root, {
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

        root.addEventListener('pointerleave', resetImage)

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

            mutations?.disconnect()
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
            className={`sue-cinematic-wellness sue-cinematic-wellness--${variant}`}
        >
            {variant === 'catalogue' && (
                <section
                    className="sue-wellness-editorial-intro"
                    aria-label="Wellness introduction"
                >
                    <div className="sue-wellness-editorial-copy">
                        <span className="sue-wellness-editorial-kicker">
                            The quiet moment
                        </span>

                        <p className="sue-wellness-editorial-title">
                            Make space for yourself.
                        </p>

                        <p className="sue-wellness-editorial-description">
                            Explore programmes designed to support
                            reflection, personal growth and everyday
                            wellbeing.
                        </p>
                    </div>

                    <figure
                        className="sue-wellness-editorial-photo"
                        data-cinematic-wellness-media=""
                    >
                        <img
                            src={wellnessPhotography}
                            alt=""
                            width={1200}
                            height={800}
                            loading="eager"
                            decoding="async"
                        />
                    </figure>
                </section>
            )}

            <div
                className="sue-wellness-page-content"
                data-cinematic-wellness-reveal=""
            >
                {children}
            </div>
        </div>
    )
}