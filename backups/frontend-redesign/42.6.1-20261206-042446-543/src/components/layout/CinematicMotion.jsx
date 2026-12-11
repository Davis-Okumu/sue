import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

import './CinematicMotion.css'

export default function CinematicMotion({
    mainRef,
    suspended = false,
}) {
    const location = useLocation()
    const progressRef = useRef(null)

    useEffect(() => {
        const main = mainRef.current

        if (!main) return undefined

        const layout = main.closest('.sue-cinematic-layout')

        if (!layout) return undefined


        let frame = 0
        let previousScroll = window.scrollY

        const update = () => {
            frame = 0

            const currentScroll = Math.max(0, window.scrollY)

            const available = Math.max(
                0,
                document.documentElement.scrollHeight -
                    window.innerHeight
            )

            const progress = available > 0
                ? Math.min(1, currentScroll / available)
                : 0

            layout.dataset.scrolled = String(
                currentScroll > 48
            )

            if (Math.abs(currentScroll - previousScroll) > 3) {
                layout.dataset.scrollDirection =
                    currentScroll > previousScroll
                        ? 'down'
                        : 'up'
            }

            previousScroll = currentScroll

            if (progressRef.current) {
                progressRef.current.style.transform =
                    `scaleX(${progress})`
            }
        }

        const schedule = () => {
            if (!frame) {
                frame = window.requestAnimationFrame(update)
            }
        }

        const resizeObserver =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(schedule)
                : null

        resizeObserver?.observe(main)

        window.addEventListener('scroll', schedule, {
            passive: true,
        })

        window.addEventListener('resize', schedule)

        update()

        return () => {
            window.removeEventListener('scroll', schedule)
            window.removeEventListener('resize', schedule)

            resizeObserver?.disconnect()

            if (frame) {
                window.cancelAnimationFrame(frame)
            }

            delete layout.dataset.scrolled
            delete layout.dataset.scrollDirection
        }
    }, [mainRef, location.pathname])

    useEffect(() => {
        const main = mainRef.current

        if (!main || suspended) return undefined

        const media = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        )

        if (
            media.matches ||
            typeof main.animate !== 'function'
        ) {
            return undefined
        }

        const animation = main.animate(
            [
                { opacity: 0.92 },
                { opacity: 1 },
            ],
            {
                duration: 360,
                easing: 'cubic-bezier(.22,1,.36,1)',
            }
        )

        const stop = () => animation.cancel()

        media.addEventListener?.('change', stop)

        return () => {
            animation.cancel()
            media.removeEventListener?.('change', stop)
        }
    }, [mainRef, location.pathname, suspended])

    return (
        <div
            className="sue-global-progress"
            aria-hidden="true"
            hidden={suspended}
        >
            <span ref={progressRef} />
        </div>
    )
}