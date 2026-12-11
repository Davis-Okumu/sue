import {
    useEffect,
    useRef,
    useState,
} from 'react'

import PageBreadcrumbs from './PageBreadcrumbs.jsx'

import {
    BANNER_FALLBACK_IMAGE,
} from './pageBanner.config.js'

import './PageBanner.css'

export default function PageBanner({
    title,
    eyebrow,
    description,
    image,
    imageAlt = '',
    variant = 'standard',
    breadcrumbs = [],
    headingLevel = 1,
}) {
    const rootRef = useRef(null)

    const [imageSource, setImageSource] = useState(image)
    const [imageUnavailable, setImageUnavailable] = useState(false)

    useEffect(() => {
        setImageSource(image)
        setImageUnavailable(false)
    }, [image])

    useEffect(() => {
        const element = rootRef.current

        if (!element) return undefined

        if (
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
        ) {
            return undefined
        }

        if (typeof element.animate !== 'function') {
            return undefined
        }

        const animation = element.animate(
            [
                {
                    opacity: 0.88,
                    transform: 'translateY(4px)',
                },
                {
                    opacity: 1,
                    transform: 'translateY(0)',
                },
            ],
            {
                duration: 260,
                easing: 'ease-out',
            }
        )

        return () => animation.cancel()
    }, [title])

    function handleImageError() {
        if (imageSource !== BANNER_FALLBACK_IMAGE) {
            setImageSource(BANNER_FALLBACK_IMAGE)
            return
        }

        setImageUnavailable(true)
    }

    const Heading = headingLevel === 1 ? 'h1' : 'h2'

    const showImage =
        Boolean(imageSource)
        && !imageUnavailable
        && variant !== 'compact'

    return (
        <section
            ref={rootRef}
            className={[
                'sue-unified-page-banner',
                `sue-unified-page-banner--${variant}`,
                showImage
                    ? 'sue-unified-page-banner--with-image'
                    : '',
            ].filter(Boolean).join(' ')}
            aria-label={title}
        >
            <div className="sue-page-banner-inner">
                <div className="sue-page-banner-content">
                    <PageBreadcrumbs items={breadcrumbs} />

                    {eyebrow && (
                        <p className="sue-page-banner-eyebrow">
                            {eyebrow}
                        </p>
                    )}

                    <Heading className="sue-page-banner-title">
                        {title}
                    </Heading>

                    {description && (
                        <p className="sue-page-banner-description">
                            {description}
                        </p>
                    )}
                </div>

                {showImage && (
                    <div className="sue-page-banner-media">
                        <img
                            src={imageSource}
                            alt={imageAlt}
                            decoding="async"
                            loading="eager"
                            onError={handleImageError}
                        />
                    </div>
                )}
            </div>
        </section>
    )
}