import { useEffect, useRef, useState } from 'react'
import './EditorialHome.css'

// Presentation only: sections and their renderer belong to HomePage.
export default function EditorialHome({ sections, labels, renderSection }) {
    const root = useRef(null)
    const [active, setActive] = useState(null)
    const [visibleKeys, setVisibleKeys] = useState(null)

    useEffect(() => {
        const nodes = [...(root.current?.querySelectorAll('[data-sue-chapter]') || [])]
        if (!nodes.length) return
        function sync() {
            const keys = nodes.filter(node => node.childElementCount > 0)
                .map(node => node.dataset.sueChapter)
            setVisibleKeys(previous => previous?.join('|') === keys.join('|') ? previous : keys)
        }
        sync()
        const mutations = typeof MutationObserver !== 'undefined' ? new MutationObserver(sync) : null
        if (mutations) nodes.forEach(node => mutations.observe(node, { childList: true }))
        if (typeof IntersectionObserver === 'undefined') return () => mutations?.disconnect()
        const reveal = new IntersectionObserver((entries) => {
            entries.forEach(({ target, isIntersecting }) => {
                if (isIntersecting) {
                    target.classList.add('sue-v2-arrived')
                    reveal.unobserve(target)
                }
            })
        }, { threshold: 0.08 })
        const current = new IntersectionObserver((entries) => {
            const visible = entries.filter(entry => entry.isIntersecting)
            if (visible.length) {
                visible.sort((a, b) => b.intersectionRatio - a.intersectionRatio)
                setActive(visible[0].target.dataset.sueChapter)
            }
        }, { rootMargin: '-18% 0px -48% 0px' })
        nodes.forEach(node => { reveal.observe(node); current.observe(node) })
        return () => { reveal.disconnect(); current.disconnect(); mutations?.disconnect() }
    }, [sections])

    function goTo(key) {
        const target = root.current?.querySelectorAll('[data-sue-chapter]')
        const destination = [...(target || [])].find(node => node.dataset.sueChapter === key)
        if (!destination) return
        setActive(key)
        destination.focus({ preventScroll: true })
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        destination.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' })
    }

    const chapters = sections.filter(section => labels[section.key] !== 'Introduction' &&
        (visibleKeys === null || visibleKeys.includes(String(section.key))))
    const navigation = chapters.length > 1 ? (
        <nav className="sue-v2-chapters" aria-label="Explore the homepage">
            <span className="sue-v2-chapter-title">Explore SUE</span>
            <div className="sue-v2-chapter-links">
                {chapters.map((section, i) => (
                    <button key={section.key} type="button"
                        aria-current={active === String(section.key) ? 'location' : undefined}
                        onClick={() => goTo(String(section.key))}>
                        <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                        {labels[section.key] || section.key}
                    </button>
                ))}
            </div>
        </nav>
    ) : null

    return (
        <div className="sue-v2-home" ref={root}>
            {sections[0] && labels[sections[0].key] !== 'Introduction' && navigation}
            {sections.map((section, i) => (
                <div key={section.key}>
                    <div className="sue-v2-chapter" data-sue-chapter={String(section.key)}
                        data-sue-layout={labels[section.key] || 'Other'}
                        tabIndex={-1}>
                        {renderSection(section)}
                    </div>
                    {i === 0 && labels[section.key] === 'Introduction' && navigation}
                </div>
            ))}
        </div>
    )
}
