import {
    useEffect,
    useState,
} from 'react'

import { useLocation } from 'react-router-dom'

import PageBanner from '../common/PageBanner.jsx'

import {
    resolvePageBanner,
} from '../common/pageBanner.config.js'

const EXISTING_HEADERS = {"books":[".sue-v2-books-hero"],"programs":[".sue-programs-hero",".sue-v2-programs-hero"],"journal":[".sue-blog-page-hero",".sue-v2-journal-hero"],"about":[".sue-about-hero"],"contact":[".sue-contact-hero",".sue-v2-info-photo-hero"],"support":[".sue-support-hero",".sue-v2-info-photo-hero"],"faq":[".sue-faq-hero",".sue-v2-info-document-hero"],"delivery":[".sue-dr-hero",".sue-v2-info-document-hero"],"privacy":[".sue-privacy-hero",".sue-v2-info-document-hero"],"terms":[".sue-terms-hero",".sue-v2-info-document-hero"],"cart":[".sue-cart-page-header",".sue-cart-page-heading",".sue-v2-cart-hero"],"account":[".sue-account-page-header"],"orders":[],"my-programs":[".sue-my-programs-hero"]}

const PROTECTED_CONTENT = [
    'form',
    'input',
    'select',
    'textarea',
    'button',
    '[role="button"]',
    '[role="alert"]',
    '[role="status"]',
    '[aria-live]',
    'video',
    'audio',
    'iframe',
    '[contenteditable="true"]',
    'a[href]',
].join(',')

function isReplaceableHeader(element) {
    if (!element) return false

    if (
        element.matches(
            'main, article, form, nav, aside, footer'
        )
    ) {
        return false
    }

    if (
        element.matches(PROTECTED_CONTENT)
        || element.querySelector(PROTECTED_CONTENT)
    ) {
        return false
    }

    // Only replace a header containing an actual page title.
    // Do not hide arbitrary sections or functional content.

    const heading = element.querySelector('h1')

    return Boolean(heading)
}

export default function RoutePageBanner({ mainRef }) {
    const { pathname } = useLocation()

    const configuration = resolvePageBanner(pathname)

    const [inspection, setInspection] = useState({
        pathname: null,
        ready: false,
        replaceable: false,
        hasHeading: false,
    })

    useEffect(() => {
        const main = mainRef.current

        if (!configuration || !main) {
            return undefined
        }

        const marked = new Set()

        let frame = 0

        const inspect = () => {
            const selectors =
                EXISTING_HEADERS[configuration.key] || []

            const candidates = selectors.length
                ? [...main.querySelectorAll(selectors.join(','))]
                : []

            const candidate = candidates.find(
                isReplaceableHeader
            )

            for (const element of marked) {
                if (element !== candidate) {
                    element.classList.remove(
                        'sue-banner-replaced'
                    )

                    marked.delete(element)
                }
            }

            if (candidate) {
                candidate.classList.add(
                    'sue-banner-replaced'
                )

                marked.add(candidate)
            }

            const hasHeading = [...main.querySelectorAll('h1')]
                .some(heading => {
                    if (
                        heading.closest('.sue-unified-page-banner')
                    ) {
                        return false
                    }

                    return !heading.closest(
                        '.sue-banner-replaced'
                    )
                })

            setInspection(previous => {
                const next = {
                    pathname,
                    ready: true,
                    replaceable: Boolean(candidate),
                    hasHeading,
                }

                if (
                    previous.pathname === next.pathname
                    && previous.ready === next.ready
                    && previous.replaceable === next.replaceable
                    && previous.hasHeading === next.hasHeading
                ) {
                    return previous
                }

                return next
            })
        }

        const scheduleInspection = () => {
            cancelAnimationFrame(frame)

            frame = requestAnimationFrame(inspect)
        }

        inspect()

        const observer = new MutationObserver(
            scheduleInspection
        )

        observer.observe(main, {
            childList: true,
            subtree: true,
        })

        return () => {
            observer.disconnect()
            cancelAnimationFrame(frame)

            for (const element of marked) {
                element.classList.remove(
                    'sue-banner-replaced'
                )
            }
        }
    }, [pathname, mainRef, configuration?.key])

    if (
        !configuration
        || !inspection.ready
        || inspection.pathname !== pathname
    ) {
        return null
    }

    // Preserve existing headings when the original header
    // contains functional controls or links.

    if (
        inspection.hasHeading
        && !inspection.replaceable
    ) {
        return null
    }

    const breadcrumbs = [
        {
            label: 'Home',
            to: '/',
        },
        ...(configuration.parent
            ? [configuration.parent]
            : []),
        {
            label: configuration.breadcrumb,
        },
    ]

    return (
        <PageBanner
            key={pathname}
            title={configuration.title}
            eyebrow={configuration.eyebrow}
            description={configuration.description}
            image={configuration.image}
            variant={configuration.variant}
            breadcrumbs={breadcrumbs}
            headingLevel={
                inspection.hasHeading ? 2 : 1
            }
        />
    )
}