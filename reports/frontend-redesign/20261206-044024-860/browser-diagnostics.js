(async () => {
    const startedAt = new Date().toISOString()

    const sleep = ms => new Promise(
        resolve => setTimeout(resolve, ms)
    )

    await sleep(1200)

    const images = [...document.images].map(image => ({
        source: (() => {
            try {
                const url = new URL(
                    image.currentSrc || image.src,
                    location.href
                )

                return url.origin + url.pathname
            } catch {
                return '(unresolved image source)'
            }
        })(),
        alt: image.getAttribute('alt'),
        loaded: image.complete && image.naturalWidth > 0,
        pending: !image.complete,
        lazy: image.loading === 'lazy',
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        renderedWidth: Math.round(
            image.getBoundingClientRect().width
        ),
        renderedHeight: Math.round(
            image.getBoundingClientRect().height
        ),
    }))

    const brokenImages = images.filter(image =>
        !image.loaded
        && !image.pending
        && !image.lazy
    )

    const pendingImages = images.filter(image =>
        image.pending || (!image.loaded && image.lazy)
    )

    const viewportWidth = document.documentElement.clientWidth

    const overflowingElements = [
        ...document.querySelectorAll('main *')
    ].filter(element => {
        const style = getComputedStyle(element)

        if (
            style.display === 'none'
            || style.visibility === 'hidden'
            || style.position === 'fixed'
        ) {
            return false
        }

        const rect = element.getBoundingClientRect()

        return (
            rect.width > 0
            && rect.height > 0
            && (
                rect.right > viewportWidth + 4
                || rect.left < -4
            )
        )
    }).slice(0, 30).map(element => ({
        tag: element.tagName,
        className: typeof element.className === 'string'
            ? element.className
            : '',
        width: Math.round(
            element.getBoundingClientRect().width
        ),
    }))

    const visibleHeadings = [
        ...document.querySelectorAll('main h1')
    ].filter(element =>
        element.getClientRects().length > 0
        && getComputedStyle(element).visibility !== 'hidden'
    )

    const main = document.querySelector('main')

    const resources = performance
        .getEntriesByType('resource')
        .filter(resource =>
            ['img', 'css', 'script', 'link']
                .includes(resource.initiatorType)
        )

    const report = {
        startedAt,
        page: location.pathname,

        viewport: {
            width: innerWidth,
            height: innerHeight,
            documentWidth: document.documentElement.scrollWidth,
            horizontalOverflow:
                document.documentElement.scrollWidth >
                viewportWidth + 4,
        },

        structure: {
            mainElements:
                document.querySelectorAll('main').length,
            visibleH1Count: visibleHeadings.length,
            visibleH1: visibleHeadings.map(
                heading => heading.textContent.trim()
            ),
            headerPresent: !!document.querySelector('header'),
            footerPresent: !!document.querySelector('footer'),
        },

        images: {
            total: images.length,
            loaded: images.filter(image => image.loaded).length,
            broken: brokenImages,
            pending: pendingImages,
            missingAlt: images.filter(
                image => image.alt === null
            ),
        },

        presentation: {
            cinematicLayout:
                !!document.querySelector('.sue-cinematic-layout'),
            commerceVariant:
                main?.getAttribute('data-sue-commerce') || null,
            reducedMotion: matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches,
            bodyFont: getComputedStyle(document.body).fontFamily,
            mainFont: main
                ? getComputedStyle(main).fontFamily
                : null,
            activeAnimations:
                document.getAnimations?.().length || 0,
        },

        overflowingElements,

        performance: {
            resourceCount: resources.length,
            transferredBytes: resources.reduce(
                (total, resource) =>
                    total + (resource.transferSize || 0),
                0
            ),
        },

        limitations: [
            'Lazy images require scrolling before verification.',
            'Overflow candidates may include intentional carousels.',
            'This report does not verify API or payment correctness.',
            'Visual approval requires human inspection.',
        ],
    }

    console.group('SUE - Browser Quality Diagnostics')
    console.log(report)
    console.table(images)
    console.table(overflowingElements)
    console.groupEnd()

    const blob = new Blob(
        [JSON.stringify(report, null, 2)],
        { type: 'application/json' }
    )

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    const pageName = location.pathname
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'home'

    link.href = url

    link.download =
        `sue-browser-${pageName}-${innerWidth}.json`

    link.click()

    setTimeout(() => URL.revokeObjectURL(url), 1000)

    return report
})()