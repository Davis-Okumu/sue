import { useEffect } from 'react'

import readingImage from '../../assets/images/editorial/home-reading.jpg'
import booksImage from '../../assets/images/editorial/books-collection.jpg'
import wellnessImage from '../../assets/images/editorial/wellness-interior.jpg'
import journalImage from '../../assets/images/editorial/journal-editorial.jpg'
import aboutImage from '../../assets/images/editorial/about-story.jpg'
import contactImage from '../../assets/images/editorial/contact-interior.jpg'

const EDITORIAL_IMAGES = [
    ['.sue-v2-books-hero-photo img', booksImage],
    ['.sue-programs-hero-media img', wellnessImage],
    ['.sue-v2-auth-photo img', readingImage],
    ['.sue-v2-account-welcome-photo img', readingImage],
    ['.sue-v2-programs-photo img', wellnessImage],
    ['.sue-v2-footer-picture img', aboutImage],
    ['img[data-sue-editorial="reading"]', readingImage],
    ['img[data-sue-editorial="books"]', booksImage],
    ['img[data-sue-editorial="wellness"]', wellnessImage],
    ['img[data-sue-editorial="journal"]', journalImage],
    ['img[data-sue-editorial="about"]', aboutImage],
    ['img[data-sue-editorial="contact"]', contactImage],
]

function getEditorialFallback(image) {
    for (const [selector, fallback] of EDITORIAL_IMAGES) {
        if (image.matches(selector)) {
            return fallback
        }
    }

    return null
}

export default function EditorialImageReliability() {
    useEffect(() => {
        const attempted = new WeakMap()

        const handleImageError = event => {
            const image = event.target

            if (!(image instanceof HTMLImageElement)) {
                return
            }

            const fallback = getEditorialFallback(image)

            if (!fallback) return

            const failedSource =
                image.currentSrc
                || image.getAttribute('src')
                || ''

            if (attempted.get(image) === failedSource) {
                return
            }

            const fallbackUrl = new URL(
                fallback,
                document.baseURI
            ).href

            if (failedSource === fallbackUrl) {
                return
            }

            // Never replace product covers, payment images,
            // logos, avatars or other transactional imagery.

            if (
                image.closest(
                    '.sue-book-card, ' +
                    '.sue-book-details-gallery, ' +
                    '.sue-cart-item, ' +
                    '.sue-cart-drawer, ' +
                    '.sue-checkout-panel'
                )
            ) {
                return
            }

            attempted.set(image, failedSource)

            image.removeAttribute('srcset')
            image.removeAttribute('sizes')
            image.src = fallback
        }

        const inspectCompletedImages = () => {
            document.querySelectorAll('img').forEach(image => {
                if (
                    image.complete
                    && image.naturalWidth === 0
                    && image.getAttribute('src')
                ) {
                    handleImageError({ target: image })
                }
            })
        }

        document.addEventListener(
            'error',
            handleImageError,
            true
        )

        inspectCompletedImages()

        return () => {
            document.removeEventListener(
                'error',
                handleImageError,
                true
            )
        }
    }, [])

    return null
}