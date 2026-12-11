import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import './EditorialMotion.css'

// Deliberately limited to browsing and reading, not authentication or commerce forms.
const browsePath = /^\/(?:books(?:\/[^/]+)?|programs(?:\/[^/]+)?|blog(?:\/[^/]+)?|about)\/?$/i

const revealSelectors = [
    '.sue-v2-books-hero-copy',
    '.sue-programs-hero-content',
    '.sue-blog-page-hero-content',
    '.sue-about-hero-content',
    '.sue-v2-book-card',
    '.sue-v2-program-card',
    '.sue-v2-journal-card',
    '.sue-v2-featured-story',
    '.sue-v2-book-story',
    '.sue-about-value-card',
    '.sue-about-team-card',
].join(',')

// No layout or application state is read or changed by this component.
export default function EditorialMotion({ mainRef, suspended = false }) {
    const { pathname } = useLocation()
    const lineRef = useRef(null)
    const suspendedRef = useRef(suspended)
    useEffect(() => { suspendedRef.current = suspended }, [suspended])
    const browsing = pathname === '/' || browsePath.test(pathname)
    // Articles already have their own reading-progress indicator.
    const article = /^\/blog\/[^/]+\/?$/i.test(pathname)
    const showProgress = browsing && !article && !suspended

    useEffect(() => {
        const root = mainRef.current
        if (!root || !browsing || pathname === '/' ||
            typeof IntersectionObserver !== 'function') return

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
        const seen = new WeakSet()
        let scanFrame = 0

        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue
                observer.unobserve(entry.target)
                if (!entry.target.isConnected || reduced.matches || suspendedRef.current ||
                    entry.target.contains(document.activeElement)) continue
                // The content is fully visible before and after this short entrance.
                entry.target.classList.add('sue-motion-arrived')
            }
        }, { threshold: 0.06 })

        const scan = () => {
            scanFrame = 0
            root.querySelectorAll(revealSelectors).forEach(node => {
                if (seen.has(node)) return
                seen.add(node)
                observer.observe(node)
            })
        }
        scan()

        // Lazy route chunks and API-rendered cards can arrive after the initial effect.
        const mutations = typeof MutationObserver === 'function'
            ? new MutationObserver(() => {
                if (!scanFrame) scanFrame = window.requestAnimationFrame(scan)
            })
            : null
        mutations?.observe(root, { childList: true, subtree: true })

        return () => {
            observer.disconnect()
            mutations?.disconnect()
            if (scanFrame) window.cancelAnimationFrame(scanFrame)
            root.querySelectorAll('.sue-motion-arrived').forEach(node =>
                node.classList.remove('sue-motion-arrived'))
        }
    }, [mainRef, pathname, browsing])

    useEffect(() => {
        const line = lineRef.current
        const root = mainRef.current
        if (!line || !root || !showProgress) return
        let frame = 0
        const measure = () => {
            frame = 0
            const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
            const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
            line.style.setProperty('--sue-scroll-progress', String(progress))
        }
        const schedule = () => {
            if (!frame) frame = window.requestAnimationFrame(measure)
        }
        measure()
        window.addEventListener('scroll', schedule, { passive: true })
        window.addEventListener('resize', schedule)
        const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null
        resize?.observe(root)
        resize?.observe(document.documentElement)
        return () => {
            window.removeEventListener('scroll', schedule)
            window.removeEventListener('resize', schedule)
            resize?.disconnect()
            if (frame) window.cancelAnimationFrame(frame)
        }
    }, [mainRef, pathname, showProgress])

    return showProgress ? (
        <div className="sue-motion-progress" ref={lineRef} aria-hidden="true" />
    ) : null
}
