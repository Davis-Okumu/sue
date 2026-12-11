import {
    useEffect,
    useRef,
    useState,
} from 'react'

import readingImage from '../../assets/images/editorial/home-reading.jpg'
import booksImage from '../../assets/images/editorial/books-collection.jpg'
import wellnessImage from '../../assets/images/editorial/wellness-interior.jpg'
import journalImage from '../../assets/images/editorial/journal-editorial.jpg'
import storyImage from '../../assets/images/editorial/about-story.jpg'

import './CinematicHome.css'

const photographs = {
    Books: booksImage,
    Wellness: wellnessImage,
    Journal: journalImage,
    'Our story': storyImage,
}

const chapterCopy = {
    Books: 'Every page opens another possibility.',
    Wellness: 'Make room for what matters.',
    Journal: 'Thoughts worth returning to.',
    'Our story': 'A little more meaning in every day.',
}

function ChapterImage({ label }) {
    const image = photographs[label]

    if (!image) return null

    return (
        <figure className="sue-cinema-photograph">
            <img
                src={image}
                alt=""
                loading="lazy"
                decoding="async"
            />
            <figcaption>
                {chapterCopy[label]}
            </figcaption>
        </figure>
    )
}

export default function CinematicHome({
    sections = [],
    labels = {},
    renderSection,
}) {
    const rootRef = useRef(null)
    const progressRef = useRef(null)
    const [active, setActive] = useState(null)

    useEffect(() => {
        const root = rootRef.current

        if (!root) return undefined

        const chapters = Array.from(
            root.querySelectorAll('[data-cinema-chapter]')
        )

        let frame = 0

        const updateProgress = () => {
            const rect = root.getBoundingClientRect()

            const distance = Math.max(
                1,
                rect.height - window.innerHeight
            )

            const progress = Math.max(
                0,
                Math.min(1, -rect.top / distance)
            )

            if (progressRef.current) {
                progressRef.current.style.transform =
                    `scaleX(${progress})`
            }

            const readingLine = window.innerHeight * 0.4

            let current = chapters[0]

            for (const chapter of chapters) {
                if (
                    chapter.getBoundingClientRect().top
                    <= readingLine
                ) {
                    current = chapter
                }
            }

            setActive(
                current?.dataset.cinemaChapter ?? null
            )
        }

        const schedule = () => {
            window.cancelAnimationFrame(frame)
            frame = window.requestAnimationFrame(
                updateProgress
            )
        }

        window.addEventListener(
            'scroll',
            schedule,
            { passive: true }
        )

        window.addEventListener('resize', schedule)

        const resizeObserver =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(schedule)
                : null

        resizeObserver?.observe(root)

        schedule()

        return () => {
            window.cancelAnimationFrame(frame)
            window.removeEventListener('scroll', schedule)
            window.removeEventListener('resize', schedule)
            resizeObserver?.disconnect()
        }
    }, [sections])

    function moveImage(event) {
        if (
            event.pointerType !== 'mouse' ||
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
        ) {
            return
        }

        const element = event.currentTarget
        const bounds = element.getBoundingClientRect()

        if (!bounds.width || !bounds.height) return

        const x = (
            (event.clientX - bounds.left) /
            bounds.width - 0.5
        ) * 14

        const y = (
            (event.clientY - bounds.top) /
            bounds.height - 0.5
        ) * 14

        element.style.setProperty('--cinema-x', `${x}px`)
        element.style.setProperty('--cinema-y', `${y}px`)
    }

    function resetImage(event) {
        event.currentTarget.style.setProperty(
            '--cinema-x', '0px'
        )

        event.currentTarget.style.setProperty(
            '--cinema-y', '0px'
        )
    }

    function navigateChapter(event, key) {
        const target = document.getElementById(
            `sue-chapter-${key}`
        )

        if (!target) return

        event.preventDefault()

        target.focus({ preventScroll: true })

        target.scrollIntoView({
            behavior: window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches ? 'instant' : 'smooth',
            block: 'start',
        })
    }

    return (
        <div className="sue-cinema" ref={rootRef}>
            <div
                className="sue-cinema-progress"
                aria-hidden="true"
            >
                <span ref={progressRef} />
            </div>

            <div className="sue-cinema-masthead">
                <span>Books. Wellness. Growth.</span>
                <span>THE SUE EDITION</span>
                <span>Read. Reflect. Discover.</span>
            </div>

            <nav
                className="sue-cinema-navigation"
                aria-label="Homepage chapters"
            >
                {sections.map((section, index) => (
                    <a
                        key={section.key}
                        href={`#sue-chapter-${section.key}`}
                        aria-current={
                            active === String(section.key)
                                ? 'location'
                                : undefined
                        }
                        onClick={(event) =>
                            navigateChapter(event, section.key)
                        }
                    >
                        <small>
                            {String(index + 1).padStart(2, '0')}
                        </small>

                        {labels[section.key] ?? section.key}
                    </a>
                ))}
            </nav>

            {sections.map((section, index) => {
                const label = labels[section.key] ?? section.key
                const isHero = label === 'Introduction'

                return (
                    <section
                        key={section.key}
                        id={`sue-chapter-${section.key}`}
                        data-cinema-chapter={section.key}
                        className={[
                            'sue-cinema-chapter',
                            isHero
                                ? 'sue-cinema-chapter--hero'
                                : '',
                        ].filter(Boolean).join(' ')}
                        tabIndex={-1}
                        aria-label={label}
                    >
                        {!isHero && (
                            <div className="sue-cinema-chapter-label">
                                <span>
                                    CHAPTER {String(index + 1)
                                        .padStart(2, '0')}
                                </span>
                                <span>{label}</span>
                            </div>
                        )}

                        {photographs[label] && (
                            <div
                                className="sue-cinema-image-stage"
                                onPointerMove={moveImage}
                                onPointerLeave={resetImage}
                            >
                                <ChapterImage label={label} />
                            </div>
                        )}

                        <div className="sue-cinema-content">
                            {renderSection(section)}
                        </div>

                        {isHero && (
                            <div className="sue-cinema-interlude">
                                <img
                                    src={readingImage}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                />

                                <div>
                                    <span>THE QUIET MOMENT</span>
                                    <p>
                                        There is more to discover
                                        in the pages ahead.
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>
                )
            })}
        </div>
    )
}