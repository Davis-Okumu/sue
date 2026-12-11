

import {
    useMemo,
    useState,
} from 'react'

import {
    ArrowRight,
    BookOpen,
    CalendarDays,
    Clock3,
    UserRound,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import './BlogCard.css'
import './EditorialJournal.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEFAULT_SETTINGS = {
    showImage: true,
    showCategory: true,
    showAuthor: false,
    showDate: true,
    showReadingTime: true,
    showExcerpt: true,
    showFeaturedBadge: false,
    showReadMore: true,

    readMoreLabel: 'Read More',
    featuredLabel: 'Featured',
    excerptLength: 160,
    imageAspectRatio: '16 / 10',
}

const VALID_VARIANTS = [
    'default',
    'compact',
    'horizontal',
    'featured',
]

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeIdentifier(value) {
    if (
        typeof value === 'string' ||
        typeof value === 'number'
    ) {
        return String(value).trim()
    }

    return ''
}

function getDisplayName(value) {
    if (value && typeof value === 'object') {
        return (
            normalizeText(value.name) ||
            normalizeText(value.fullName) ||
            normalizeText(value.title) ||
            normalizeText(value.label) ||
            [
                normalizeText(value.firstName),
                normalizeText(value.lastName),
            ].filter(Boolean).join(' ')
        )
    }

    return normalizeText(value)
}

function normalizeImage(value) {
    const source = typeof value === 'object'
        ? value?.url ?? value?.src
        : value

    const image = normalizeText(source)

    if (!image) {
        return null
    }

    if (
        image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        return url.protocol === 'https:'
            ? url.href
            : null
    } catch {
        return null
    }
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date
}

function formatPublicationDate(value) {
    const date = normalizeDate(value)

    if (!date) {
        return null
    }

    return new Intl.DateTimeFormat('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function normalizeReadingTime(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return null
    }

    if (typeof value === 'number') {
        return Number.isFinite(value) && value > 0
            ? `${Math.ceil(value)} min read`
            : null
    }

    const text = normalizeText(value)

    if (!text) {
        return null
    }

    if (/^\d+(\.\d+)?$/.test(text)) {
        const minutes = Number(text)

        return minutes > 0
            ? `${Math.ceil(minutes)} min read`
            : null
    }

    return text
}

function normalizeExcerpt(value, maximumLength = 160) {
    const text = normalizeText(value)
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

    if (!text) {
        return ''
    }

    const parsedLength = Number(maximumLength)

    const limit =
        Number.isFinite(parsedLength) &&
            parsedLength >= 40
            ? Math.min(parsedLength, 1000)
            : 160

    if (text.length <= limit) {
        return text
    }

    const shortened = text.slice(0, limit)
    const lastSpace = shortened.lastIndexOf(' ')

    return `${lastSpace > limit * 0.7
        ? shortened.slice(0, lastSpace)
        : shortened
        }…`
}

function normalizeArticle(article) {
    if (
        !article ||
        typeof article !== 'object'
    ) {
        return null
    }

    const id = normalizeIdentifier(
        article.id ??
        article.publicId ??
        article.public_id ??
        article.slug
    )

    const slug = normalizeIdentifier(article.slug)

    const title =
        normalizeText(article.title) ||
        normalizeText(article.name)

    if (!id || !title) {
        return null
    }

    const status = normalizeText(
        article.status
    ).toLowerCase()

    if (
        article.isPublished === false ||
        article.is_published === false ||
        article.isVisible === false ||
        article.is_visible === false ||
        [
            'draft',
            'archived',
            'deleted',
            'unpublished',
            'scheduled',
            'inactive',
            'private',
        ].includes(status)
    ) {
        return null
    }

    const publishedAt =
        article.publishedAt ??
        article.published_at ??
        article.publicationDate ??
        article.date ??
        null

    const publicationDate = normalizeDate(publishedAt)

    if (
        publicationDate &&
        publicationDate.getTime() > Date.now()
    ) {
        return null
    }

    const image = [
        article.coverImage,
        article.cover_image,
        article.featuredImage,
        article.featured_image,
        article.image,
        article.imageUrl,
        article.thumbnail,
        article.images?.[0],
    ].map(normalizeImage).find(Boolean) ?? null

    const category = getDisplayName(
        article.category ??
        article.categoryName ??
        article.category_name
    )

    const author = getDisplayName(
        article.author ??
        article.authorName ??
        article.author_name
    )

    const readingTime = normalizeReadingTime(
        article.readingTime ??
        article.reading_time ??
        article.readingTimeMinutes ??
        article.reading_time_minutes ??
        article.readTime
    )

    return {
        id,
        slug,
        title,
        category,
        author,
        image,

        imageAlt:
            normalizeText(article.imageAlt) ||
            normalizeText(article.image_alt) ||
            title,

        excerpt:
            normalizeText(article.excerpt) ||
            normalizeText(article.summary) ||
            normalizeText(article.description),

        publishedAt,
        publicationDate,
        formattedDate: formatPublicationDate(publishedAt),
        readingTime,

        isFeatured:
            article.isFeatured === true ||
            article.is_featured === true ||
            article.featured === true,

        href: slug
            ? `/blog/${encodeURIComponent(slug)}`
            : null,
    }
}

/* =========================================================
   IMAGE COMPONENT
   ========================================================= */

function ArticleImage({
    article,
    settings,
    priority,
}) {
    const [failedSource, setFailedSource] =
        useState(null)

    const showImage =
        article.image &&
        article.image !== failedSource

    const imageContent = showImage ? (
        <img
            src={article.image}
            alt={article.imageAlt}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            onError={() =>
                setFailedSource(article.image)
            }
        />
    ) : (
        <div className="sue-blog-card-placeholder">
            <BookOpen
                size={42}
                strokeWidth={1.2}
                aria-hidden="true"
            />

            <span>Read. Reflect. Grow.</span>
        </div>
    )

    return (
        <div
            className="sue-blog-card-media"
            style={{
                '--blog-card-image-ratio':
                    settings.imageAspectRatio,
            }}
        >
            {article.href ? (
                <Link
                    to={article.href}
                    className="sue-blog-card-image-link"
                    aria-label={`Read ${article.title}`}
                    tabIndex={-1}
                >
                    {imageContent}
                    <span className="sue-v2-journal-image-action" aria-hidden="true">
                        Read article <ArrowRight size={18} />
                    </span>
                </Link>
            ) : (
                <div className="sue-blog-card-image-link">
                    {imageContent}
                </div>
            )}

            {settings.showFeaturedBadge &&
                article.isFeatured && (
                    <span className="sue-blog-card-featured-badge">
                        {settings.featuredLabel}
                    </span>
                )}
        </div>
    )
}

/* =========================================================
   ARTICLE METADATA
   ========================================================= */

function ArticleMetadata({
    article,
    settings,
}) {
    const showAuthor =
        settings.showAuthor && article.author

    const showDate =
        settings.showDate && article.formattedDate

    const showReadingTime =
        settings.showReadingTime &&
        article.readingTime

    if (
        !showAuthor &&
        !showDate &&
        !showReadingTime
    ) {
        return null
    }

    return (
        <div className="sue-blog-card-metadata">
            {showAuthor && (
                <span className="sue-blog-card-meta-item">
                    <UserRound
                        size={14}
                        aria-hidden="true"
                    />

                    <span>{article.author}</span>
                </span>
            )}

            {showDate && (
                <span className="sue-blog-card-meta-item">
                    <CalendarDays
                        size={14}
                        aria-hidden="true"
                    />

                    <time
                        dateTime={
                            article.publicationDate.toISOString()
                        }
                    >
                        {article.formattedDate}
                    </time>
                </span>
            )}

            {showReadingTime && (
                <span className="sue-blog-card-meta-item">
                    <Clock3
                        size={14}
                        aria-hidden="true"
                    />

                    <span>{article.readingTime}</span>
                </span>
            )}
        </div>
    )
}

/* =========================================================
   MAIN BLOG CARD
   ========================================================= */

export default function BlogCard({
    article: providedArticle,

    variant = 'default',

    settings: providedSettings,

    showImage,
    showCategory,
    showAuthor,
    showDate,
    showReadingTime,
    showExcerpt,
    showFeaturedBadge,
    showReadMore,

    excerptLength,
    readMoreLabel,

    priority = false,

    className = '',
}) {
    const article = useMemo(
        () => normalizeArticle(providedArticle),
        [providedArticle]
    )

    const settings = {
        ...DEFAULT_SETTINGS,
        ...(providedSettings ?? {}),
    }

    /*
     * Explicit component props take precedence over
     * shared settings and default configuration.
     */

    const overrides = {
        showImage,
        showCategory,
        showAuthor,
        showDate,
        showReadingTime,
        showExcerpt,
        showFeaturedBadge,
        showReadMore,
        excerptLength,
        readMoreLabel,
    }

    for (const [key, value] of Object.entries(overrides)) {
        if (value !== undefined) {
            settings[key] = value
        }
    }

    const normalizedVariant =
        VALID_VARIANTS.includes(variant)
            ? variant
            : 'default'

    if (!article) {
        return null
    }

    const excerpt = normalizeExcerpt(
        article.excerpt,
        settings.excerptLength
    )

    const classes = [
        'sue-blog-card',
        'sue-v2-journal-card',
        `sue-blog-card--${normalizedVariant}`,
        !settings.showImage
            ? 'sue-blog-card--no-image'
            : '',
        className,
    ].filter(Boolean).join(' ')

    return (
        <article className={classes}>
            {settings.showImage && (
                <ArticleImage
                    article={article}
                    settings={settings}
                    priority={priority}
                />
            )}

            <div className="sue-blog-card-content">
                {settings.showCategory &&
                    article.category && (
                        <span className="sue-blog-card-category">
                            {article.category}
                        </span>
                    )}

                {!settings.showImage &&
                    settings.showFeaturedBadge &&
                    article.isFeatured && (
                        <span className="sue-blog-card-inline-featured">
                            {settings.featuredLabel}
                        </span>
                    )}

                <h3 className="sue-blog-card-title">
                    {article.href ? (
                        <Link to={article.href}>
                            {article.title}
                        </Link>
                    ) : article.title}
                </h3>

                {settings.showExcerpt && excerpt && (
                    <p className="sue-blog-card-excerpt">
                        {excerpt}
                    </p>
                )}

                <div className="sue-v2-journal-card-footer">
                <ArticleMetadata
                    article={article}
                    settings={settings}
                />

                {settings.showReadMore &&
                    article.href && (
                        <div className="sue-blog-card-footer">
                            <Link
                                to={article.href}
                                className="sue-blog-card-read-more"
                                aria-label={`${settings.readMoreLabel}: ${article.title}`}
                            >
                                <span>
                                    {settings.readMoreLabel}
                                </span>

                                <ArrowRight
                                    size={17}
                                    strokeWidth={1.7}
                                    aria-hidden="true"
                                />
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </article>
    )
}

/* =========================================================
   LOADING SKELETON
   ========================================================= */

export function BlogCardSkeleton({
    variant = 'default',
    className = '',
    showImage = true,
}) {
    const normalizedVariant =
        VALID_VARIANTS.includes(variant)
            ? variant
            : 'default'

    return (
        <div
            className={[
                'sue-blog-card',
                'sue-blog-card-skeleton',
                `sue-blog-card--${normalizedVariant}`,
                !showImage
                    ? 'sue-blog-card--no-image'
                    : '',
                className,
            ].filter(Boolean).join(' ')}
            aria-hidden="true"
        >
            {showImage && (
                <div className="sue-blog-card-skeleton-image" />
            )}

            <div className="sue-blog-card-skeleton-content">
                <div className="sue-blog-card-skeleton-category" />

                <div className="sue-blog-card-skeleton-title" />

                <div className="sue-blog-card-skeleton-title sue-blog-card-skeleton-title--short" />

                <div className="sue-blog-card-skeleton-meta" />

                <div className="sue-blog-card-skeleton-line" />

                <div className="sue-blog-card-skeleton-line sue-blog-card-skeleton-line--short" />

                <div className="sue-blog-card-skeleton-action" />
            </div>
        </div>
    )
}
