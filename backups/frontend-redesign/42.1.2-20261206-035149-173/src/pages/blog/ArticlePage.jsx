
import {
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CalendarDays,
    Check,
    ChevronRight,
    CircleAlert,
    Clock3,
    Copy,
    Leaf,
    Link2,
    List,
    Mail,
    RefreshCw,
    Share2,
    UserRound,
} from 'lucide-react'

import BlogGrid from '../../components/blog/BlogGrid.jsx'

import {
    getArticleBySlug,
    getRelatedArticles,
} from '../../services/blog.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './ArticlePage.css'
import '../../components/blog/EditorialJournal.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_SETTINGS = {
    showBreadcrumbs: true,
    showCategory: true,
    showAuthor: true,
    showDate: true,
    showUpdatedDate: true,
    showReadingTime: true,
    showFeaturedImage: true,
    showImageCaption: true,
    showReadingProgress: true,
    showTableOfContents: true,
    showSharing: true,
    showTags: true,
    showAuthorBiography: true,
    showRelatedArticles: true,
    showEducationalNotice: true,
    showCommunitySection: true,

    relatedArticlesLimit: 3,

    relatedHeading: 'Continue Reading',

    relatedDescription:
        'Discover more thoughtful stories and insights from the SUE Journal.',

    educationalNotice:
        'This article is provided for educational and informational purposes. It is not a substitute for professional mental health advice, diagnosis or treatment.',

    communityHeading:
        'Continue Your Journey of Growth',

    communityDescription:
        'Explore our collection of books and educational wellness programs for more opportunities to learn and reflect.',
}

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

function normalizeImage(value) {
    const image = normalizeText(
        value && typeof value === 'object'
            ? value.url ?? value.src
            : value
    )

    if (
        image.startsWith('https://') ||
        (
            image.startsWith('/') &&
            !image.startsWith('//') &&
            !image.includes('\\')
        )
    ) {
        return image
    }

    return ''
}

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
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

function formatDate(value) {
    const date = normalizeDate(value)

    if (!date) {
        return ''
    }

    return new Intl.DateTimeFormat(
        'en-KE',
        {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'Africa/Nairobi',
        }
    ).format(date)
}

function normalizeCategory(category) {
    if (typeof category === 'string') {
        return {
            name: category,
            slug: normalizeSlug(category),
        }
    }

    if (
        !category ||
        typeof category !== 'object'
    ) {
        return null
    }

    const name = normalizeText(
        category.name ??
        category.label ??
        category.title
    )

    if (!name) {
        return null
    }

    return {
        id: normalizeIdentifier(category.id),
        name,

        slug:
            normalizeText(category.slug) ||
            normalizeSlug(name),
    }
}

function normalizeAuthor(author) {
    if (typeof author === 'string') {
        return {
            name: author,
            slug: normalizeSlug(author),
            image: '',
            biography: '',
            role: '',
        }
    }

    if (
        !author ||
        typeof author !== 'object'
    ) {
        return null
    }

    const name =
        normalizeText(
            author.name ??
            author.fullName ??
            author.full_name
        ) ||
        [
            normalizeText(author.firstName),
            normalizeText(author.lastName),
        ].filter(Boolean).join(' ')

    if (!name) {
        return null
    }

    return {
        id: normalizeIdentifier(author.id),
        name,

        slug:
            normalizeText(author.slug) ||
            normalizeSlug(name),

        image: normalizeImage(
            author.image ??
            author.avatar ??
            author.profileImage ??
            author.profile_image
        ),

        role: normalizeText(
            author.role ??
            author.position ??
            author.title
        ),

        biography: normalizeText(
            author.biography ??
            author.bio ??
            author.description
        ),
    }
}

function normalizeTags(tags) {
    if (!Array.isArray(tags)) {
        return []
    }

    const seen = new Set()

    return tags.reduce((result, tag) => {
        const name = normalizeText(
            typeof tag === 'string'
                ? tag
                : tag?.name ?? tag?.label
        )

        const slug =
            normalizeText(tag?.slug) ||
            normalizeSlug(name)

        if (
            !name ||
            !slug ||
            seen.has(slug)
        ) {
            return result
        }

        seen.add(slug)

        result.push({
            name,
            slug,
        })

        return result
    }, [])
}

function normalizeSafeLink(value) {
    const url = normalizeText(value)

    if (
        url.startsWith('/') &&
        !url.startsWith('//') &&
        !url.includes('\\')
    ) {
        return url
    }

    try {
        const parsed = new URL(url)

        return parsed.protocol === 'https:'
            ? parsed.href
            : ''
    } catch {
        return ''
    }
}

/* =========================================================
   STRUCTURED ARTICLE CONTENT
   ========================================================= */

function normalizeContentBlocks(content) {
    let source = content

    if (
        source &&
        typeof source === 'object' &&
        !Array.isArray(source)
    ) {
        source =
            source.blocks ??
            source.sections ??
            source.content ??
            []
    }

    if (typeof source === 'string') {
        source = source
            .split(/\n\s*\n/)
            .map((text) => ({
                type: 'paragraph',
                text,
            }))
    }

    if (!Array.isArray(source)) {
        return []
    }

    const headingIds = new Set()

    function createHeadingId(text, index) {
        const base =
            normalizeSlug(text) ||
            `section-${index + 1}`

        let id = `article-${base}`
        let suffix = 2

        while (headingIds.has(id)) {
            id = `article-${base}-${suffix}`
            suffix += 1
        }

        headingIds.add(id)

        return id
    }

    return source.reduce(
        (result, block, index) => {
            if (typeof block === 'string') {
                block = {
                    type: 'paragraph',
                    text: block,
                }
            }

            if (
                !block ||
                typeof block !== 'object'
            ) {
                return result
            }

            const type = normalizeText(
                block.type
            ).toLowerCase()

            const text = normalizeText(
                block.text ??
                block.content ??
                block.value
            )

            const key =
                `article-block-${index}`

            if (
                [
                    'heading',
                    'h2',
                    'h3',
                    'h4',
                ].includes(type) &&
                text
            ) {
                const requestedLevel =
                    Number(
                        block.level ??
                        type.slice(1)
                    )

                const level =
                    [2, 3, 4].includes(
                        requestedLevel
                    )
                        ? requestedLevel
                        : 2

                result.push({
                    key,
                    type: 'heading',
                    text,
                    level,
                    id: createHeadingId(
                        text,
                        index
                    ),
                })

                return result
            }

            if (
                [
                    'paragraph',
                    'text',
                ].includes(type) &&
                text
            ) {
                result.push({
                    key,
                    type: 'paragraph',
                    text,
                })

                return result
            }

            if (
                [
                    'quote',
                    'blockquote',
                ].includes(type) &&
                text
            ) {
                result.push({
                    key,
                    type: 'quote',
                    text,

                    attribution:
                        normalizeText(
                            block.attribution ??
                            block.author
                        ),
                })

                return result
            }

            if (
                [
                    'list',
                    'ordered_list',
                    'unordered_list',
                    'ol',
                    'ul',
                ].includes(type)
            ) {
                const items = Array.isArray(
                    block.items
                )
                    ? block.items
                        .map((item) =>
                            normalizeText(
                                typeof item === 'string'
                                    ? item
                                    : item?.text
                            )
                        )
                        .filter(Boolean)
                    : []

                if (items.length > 0) {
                    result.push({
                        key,
                        type: 'list',
                        items,

                        ordered:
                            block.ordered === true ||
                            type === 'ordered_list' ||
                            type === 'ol',
                    })
                }

                return result
            }

            if (type === 'image') {
                const image = normalizeImage(
                    block.url ??
                    block.src ??
                    block.image
                )

                if (image) {
                    result.push({
                        key,
                        type: 'image',
                        image,

                        alt: normalizeText(
                            block.alt ??
                            block.imageAlt
                        ),

                        caption: normalizeText(
                            block.caption
                        ),
                    })
                }

                return result
            }

            if (
                type === 'callout' &&
                text
            ) {
                result.push({
                    key,
                    type: 'callout',
                    text,

                    title: normalizeText(
                        block.title
                    ),
                })

                return result
            }

            if (type === 'divider') {
                result.push({
                    key,
                    type: 'divider',
                })

                return result
            }

            if (type === 'link') {
                const url = normalizeSafeLink(
                    block.url ??
                    block.href
                )

                if (url && text) {
                    result.push({
                        key,
                        type: 'link',
                        url,
                        text,
                    })
                }
            }

            return result
        },
        []
    )
}

/* =========================================================
   READING TIME
   ========================================================= */

function calculateReadingTime(blocks) {
    const text = blocks
        .map((block) => [
            block.title,
            block.text,
            ...(block.items ?? []),
        ].filter(Boolean).join(' '))
        .join(' ')
        .trim()

    if (!text) {
        return null
    }

    const wordCount =
        text.split(/\s+/).length

    return Math.max(
        1,
        Math.ceil(wordCount / 220)
    )
}

/* =========================================================
   ARTICLE NORMALIZATION
   ========================================================= */

function normalizeArticle(response) {
    const raw =
        response?.article ??
        response

    if (
        !raw ||
        typeof raw !== 'object'
    ) {
        return null
    }

    const title = normalizeText(
        raw.title ??
        raw.name
    )

    const slug = normalizeText(raw.slug)

    const status = normalizeText(
        raw.status
    ).toLowerCase()

    const publishedAt =
        raw.publishedAt ??
        raw.published_at ??
        raw.publicationDate ??
        raw.date ??
        null

    const publicationDate =
        normalizeDate(publishedAt)

    if (
        !title ||
        !slug ||
        raw.isPublished === false ||
        raw.is_published === false ||
        raw.isVisible === false ||
        raw.is_visible === false ||
        [
            'draft',
            'archived',
            'deleted',
            'private',
            'scheduled',
            'unpublished',
            'inactive',
        ].includes(status) ||
        (
            publicationDate &&
            publicationDate.getTime() > Date.now()
        )
    ) {
        return null
    }

    const blocks = normalizeContentBlocks(
        raw.contentBlocks ??
        raw.content_blocks ??
        raw.blocks ??
        raw.content ??
        raw.body ??
        raw.sections
    )

    const suppliedReadingTime = Number(
        raw.readingTimeMinutes ??
        raw.reading_time_minutes ??
        raw.readingTime
    )

    const readingTime =
        Number.isFinite(suppliedReadingTime) &&
            suppliedReadingTime > 0
            ? Math.ceil(suppliedReadingTime)
            : calculateReadingTime(blocks)

    return {
        id: normalizeIdentifier(
            raw.id ??
            raw.publicId ??
            raw.public_id ??
            slug
        ),

        slug,
        title,

        excerpt: normalizeText(
            raw.excerpt ??
            raw.summary ??
            raw.shortDescription ??
            raw.description
        ),

        category: normalizeCategory(
            raw.category
        ),

        author: normalizeAuthor(
            raw.author
        ),

        image: normalizeImage(
            raw.featuredImage ??
            raw.featured_image ??
            raw.coverImage ??
            raw.image ??
            raw.imageUrl
        ),

        imageAlt: normalizeText(
            raw.imageAlt ??
            raw.image_alt ??
            raw.featuredImage?.alt
        ),

        imageCaption: normalizeText(
            raw.imageCaption ??
            raw.image_caption ??
            raw.featuredImage?.caption
        ),

        publishedAt,

        updatedAt:
            raw.updatedAt ??
            raw.updated_at ??
            null,

        readingTime,
        blocks,

        tags: normalizeTags(raw.tags),

        seo: {
            title: normalizeText(
                raw.seo?.title ??
                raw.metaTitle
            ),

            description: normalizeText(
                raw.seo?.description ??
                raw.metaDescription
            ),

            image: normalizeImage(
                raw.seo?.image ??
                raw.ogImage
            ),
        },

        settings:
            raw.settings &&
                typeof raw.settings === 'object'
                ? raw.settings
                : {},
    }
}

/* =========================================================
   ARTICLE REQUEST HOOK
   ========================================================= */

function useArticle(slug) {
    const [version, setVersion] = useState(0)

    const [state, setState] = useState({
        slug: null,
        version: -1,
        article: null,
        error: null,
        notFound: false,
    })

    useEffect(() => {
        if (!slug) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadArticle() {
            try {
                const response =
                    await getArticleBySlug(
                        slug,
                        {
                            signal: controller.signal,
                        }
                    )

                if (!active) {
                    return
                }

                const article =
                    normalizeArticle(response)

                setState({
                    slug,
                    version,
                    article,
                    error: null,
                    notFound: !article,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                const notFound =
                    Number(
                        error?.status ??
                        error?.response?.status
                    ) === 404

                setState({
                    slug,
                    version,
                    article: null,

                    error:
                        notFound
                            ? null
                            : error,

                    notFound,
                })
            }
        }

        loadArticle()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        slug,
        version,
    ])

    const current =
        state.slug === slug &&
        state.version === version

    return {
        article:
            current
                ? state.article
                : null,

        error:
            current
                ? state.error
                : null,

        notFound:
            !slug ||
            (
                current &&
                state.notFound
            ),

        isLoading:
            Boolean(slug) &&
            !current,

        retry: () => {
            setVersion(
                (previous) => previous + 1
            )
        },
    }
}

/* =========================================================
   RELATED ARTICLES HOOK
   ========================================================= */

function useRelatedArticles(
    slug,
    limit,
    enabled
) {
    const [version, setVersion] = useState(0)

    const requestKey =
        `${slug ?? ''}:${limit}:${version}`

    const [state, setState] = useState({
        requestKey: null,
        articles: [],
        error: null,
    })

    useEffect(() => {
        if (!enabled || !slug) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadRelated() {
            try {
                const response =
                    await getRelatedArticles(
                        slug,
                        limit,
                        {
                            signal: controller.signal,
                        }
                    )

                if (!active) {
                    return
                }

                const items = Array.isArray(
                    response
                )
                    ? response
                    : response?.items ??
                    response?.articles ??
                    []

                const articles =
                    Array.isArray(items)
                        ? items
                            .filter(
                                (item) =>
                                    item?.slug &&
                                    item.slug !== slug
                            )
                            .slice(0, limit)
                        : []

                setState({
                    requestKey,
                    articles,
                    error: null,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    requestKey,
                    articles: [],
                    error,
                })
            }
        }

        loadRelated()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        slug,
        limit,
        enabled,
        requestKey,
    ])

    const current =
        state.requestKey === requestKey

    return {
        articles:
            enabled && current
                ? state.articles
                : [],

        error:
            enabled && current
                ? state.error
                : null,

        isLoading:
            Boolean(enabled && slug) &&
            !current,

        retry: () => {
            setVersion(
                (previous) => previous + 1
            )
        },
    }
}

/* =========================================================
   SEO HELPERS
   ========================================================= */

function useArticleSeo(article) {
    useEffect(() => {
        if (!article) {
            return undefined
        }

        const previousTitle =
            document.title

        const title =
            article.seo.title ||
            `${article.title} | SUE Journal`

        const description =
            article.seo.description ||
            article.excerpt

        const canonicalUrl = new URL(
            `/blog/${encodeURIComponent(article.slug)}`,
            window.location.origin
        ).href

        const image =
            article.seo.image ||
            article.image

        const cleanups = []

        document.title = title

        function setMeta(
            attribute,
            name,
            value
        ) {
            if (!value) {
                return
            }

            let element =
                document.querySelector(
                    `meta[${attribute}="${name}"]`
                )

            const created = !element

            if (!element) {
                element =
                    document.createElement('meta')

                element.setAttribute(
                    attribute,
                    name
                )

                document.head.appendChild(
                    element
                )
            }

            const previous =
                element.getAttribute('content')

            element.setAttribute(
                'content',
                value
            )

            cleanups.push(() => {
                if (created) {
                    element.remove()
                } else if (previous === null) {
                    element.removeAttribute(
                        'content'
                    )
                } else {
                    element.setAttribute(
                        'content',
                        previous
                    )
                }
            })
        }

        setMeta(
            'name',
            'description',
            description
        )

        setMeta(
            'property',
            'og:title',
            title
        )

        setMeta(
            'property',
            'og:description',
            description
        )

        setMeta(
            'property',
            'og:type',
            'article'
        )

        setMeta(
            'property',
            'og:url',
            canonicalUrl
        )

        setMeta(
            'property',
            'og:site_name',
            'SUE'
        )

        if (image) {
            const imageUrl = new URL(
                image,
                window.location.origin
            ).href

            setMeta(
                'property',
                'og:image',
                imageUrl
            )

            setMeta(
                'name',
                'twitter:image',
                imageUrl
            )
        }

        setMeta(
            'name',
            'twitter:card',
            image
                ? 'summary_large_image'
                : 'summary'
        )

        setMeta(
            'name',
            'twitter:title',
            title
        )

        setMeta(
            'name',
            'twitter:description',
            description
        )

        const publishedDate =
            normalizeDate(
                article.publishedAt
            )

        if (publishedDate) {
            setMeta(
                'property',
                'article:published_time',
                publishedDate.toISOString()
            )
        }

        const updatedDate =
            normalizeDate(
                article.updatedAt
            )

        if (updatedDate) {
            setMeta(
                'property',
                'article:modified_time',
                updatedDate.toISOString()
            )
        }

        let canonical =
            document.querySelector(
                'link[rel="canonical"]'
            )

        const createdCanonical =
            !canonical

        if (!canonical) {
            canonical =
                document.createElement('link')

            canonical.rel = 'canonical'

            document.head.appendChild(
                canonical
            )
        }

        const previousCanonical =
            canonical.getAttribute('href')

        canonical.href = canonicalUrl

        return () => {
            document.title = previousTitle

            cleanups.reverse().forEach(
                (cleanup) => cleanup()
            )

            if (createdCanonical) {
                canonical.remove()
            } else if (
                previousCanonical === null
            ) {
                canonical.removeAttribute(
                    'href'
                )
            } else {
                canonical.setAttribute(
                    'href',
                    previousCanonical
                )
            }
        }
    }, [article])
}

/* =========================================================
   READING PROGRESS HOOK
   ========================================================= */

function useReadingProgress(
    contentRef,
    articleId,
    enabled
) {
    const [progress, setProgress] =
        useState(0)

    useEffect(() => {
        if (!enabled || !articleId) {
            return undefined
        }

        let frame = 0

        function updateProgress() {
            const element =
                contentRef.current

            if (!element) {
                return
            }

            const rectangle =
                element.getBoundingClientRect()

            const headerHeight =
                document.querySelector(
                    '.sue-header'
                )?.getBoundingClientRect().height ??
                88

            const viewportHeight =
                window.innerHeight

            const distance =
                rectangle.height -
                viewportHeight +
                headerHeight

            let nextProgress

            if (distance <= 0) {
                nextProgress =
                    rectangle.bottom <= viewportHeight
                        ? 100
                        : 0
            } else {
                nextProgress =
                    (
                        (
                            headerHeight -
                            rectangle.top
                        ) / distance
                    ) * 100
            }

            setProgress(
                Math.min(
                    100,
                    Math.max(
                        0,
                        Math.round(nextProgress)
                    )
                )
            )
        }

        function scheduleUpdate() {
            window.cancelAnimationFrame(
                frame
            )

            frame =
                window.requestAnimationFrame(
                    updateProgress
                )
        }

        window.addEventListener(
            'scroll',
            scheduleUpdate,
            { passive: true }
        )

        window.addEventListener(
            'resize',
            scheduleUpdate
        )

        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(
                    scheduleUpdate
                )
                : null

        if (contentRef.current) {
            observer?.observe(
                contentRef.current
            )
        }

        scheduleUpdate()

        return () => {
            window.cancelAnimationFrame(
                frame
            )

            window.removeEventListener(
                'scroll',
                scheduleUpdate
            )

            window.removeEventListener(
                'resize',
                scheduleUpdate
            )

            observer?.disconnect()
        }
    }, [
        contentRef,
        articleId,
        enabled,
    ])

    return enabled
        ? progress
        : 0
}

/* =========================================================
   READING PROGRESS COMPONENT
   ========================================================= */

function ReadingProgress({ progress }) {
    return (
        <div
            className="sue-article-reading-progress"
            role="progressbar"
            aria-label="Article reading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
        >
            <span
                style={{
                    width: `${progress}%`,
                }}
            />
        </div>
    )
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function ArticleBreadcrumbs({
    article,
}) {
    return (
        <nav
            className="sue-article-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <Link to="/blog">Blog</Link>

            {article.category && (
                <>
                    <ChevronRight
                        size={14}
                        aria-hidden="true"
                    />

                    <Link
                        to={`/blog?category=${encodeURIComponent(article.category.slug)}`}
                    >
                        {article.category.name}
                    </Link>
                </>
            )}

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                {article.title}
            </span>
        </nav>
    )
}

/* =========================================================
   AUTHOR AVATAR
   ========================================================= */

function AuthorAvatar({
    author,
    large = false,
}) {
    const [failedImage, setFailedImage] =
        useState('')

    const showImage =
        Boolean(author?.image) &&
        failedImage !== author.image

    return (
        <span
            className={[
                'sue-article-author-avatar',
                large
                    ? 'sue-article-author-avatar--large'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {showImage ? (
                <img
                    src={author.image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() =>
                        setFailedImage(
                            author.image
                        )
                    }
                />
            ) : (
                <UserRound
                    size={large ? 34 : 21}
                    strokeWidth={1.4}
                    aria-hidden="true"
                />
            )}
        </span>
    )
}

/* =========================================================
   ARTICLE METADATA
   ========================================================= */

function ArticleMetadata({
    article,
    settings,
}) {
    const publishedDate =
        formatDate(article.publishedAt)

    const updatedDate =
        formatDate(article.updatedAt)

    const showUpdated =
        settings.showUpdatedDate !== false &&
        updatedDate &&
        publishedDate &&
        normalizeDate(article.updatedAt) >
        normalizeDate(article.publishedAt) &&
        updatedDate !== publishedDate

    return (
        <div className="sue-article-metadata">
            {settings.showAuthor !== false &&
                article.author && (
                    <div className="sue-article-author-meta">
                        <AuthorAvatar
                            author={article.author}
                        />

                        <div>
                            <span className="sue-article-meta-label">
                                Written by
                            </span>

                            <strong>
                                {article.author.name}
                            </strong>
                        </div>
                    </div>
                )}

            {settings.showDate !== false &&
                publishedDate && (
                    <span className="sue-article-meta-item">
                        <CalendarDays
                            size={17}
                            strokeWidth={1.6}
                            aria-hidden="true"
                        />

                        <time
                            dateTime={
                                normalizeDate(
                                    article.publishedAt
                                ).toISOString()
                            }
                        >
                            {publishedDate}
                        </time>
                    </span>
                )}

            {settings.showReadingTime !== false &&
                article.readingTime && (
                    <span className="sue-article-meta-item">
                        <Clock3
                            size={17}
                            strokeWidth={1.6}
                            aria-hidden="true"
                        />

                        {article.readingTime} min read
                    </span>
                )}

            {showUpdated && (
                <span className="sue-article-updated">
                    Updated {updatedDate}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   ARTICLE HEADER
   ========================================================= */

function ArticleHeader({
    article,
    settings,
}) {
    return (
        <header className="sue-article-header">
            <Link
                to="/blog"
                className="sue-article-back-link"
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Back to Journal
            </Link>

            {settings.showCategory !== false &&
                article.category && (
                    <Link
                        to={`/blog?category=${encodeURIComponent(article.category.slug)}`}
                        className="sue-article-category"
                    >
                        <Leaf
                            size={15}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />

                        {article.category.name}
                    </Link>
                )}

            <h1>{article.title}</h1>

            {article.excerpt && (
                <p className="sue-article-excerpt">
                    {article.excerpt}
                </p>
            )}

            <ArticleMetadata
                article={article}
                settings={settings}
            />
        </header>
    )
}

/* =========================================================
   ARTICLE IMAGE
   ========================================================= */

function ArticleImage({
    image,
    alt = '',
    caption = '',
    featured = false,
}) {
    const [failedImage, setFailedImage] =
        useState('')

    if (!image) {
        return null
    }

    const failed =
        failedImage === image

    return (
        <figure
            className={[
                'sue-article-image',
                featured
                    ? 'sue-article-image--featured'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {failed ? (
                <div
                    className="sue-article-image-fallback"
                    role="img"
                    aria-label={
                        alt ||
                        'Article image unavailable'
                    }
                >
                    <BookOpen
                        size={45}
                        strokeWidth={1.2}
                        aria-hidden="true"
                    />

                    <span>
                        Image unavailable
                    </span>
                </div>
            ) : (
                <img
                    src={image}
                    alt={alt}
                    loading={
                        featured
                            ? 'eager'
                            : 'lazy'
                    }
                    fetchPriority={
                        featured
                            ? 'high'
                            : 'auto'
                    }
                    decoding="async"
                    onError={() =>
                        setFailedImage(image)
                    }
                />
            )}

            {caption && !failed && (
                <figcaption>
                    {caption}
                </figcaption>
            )}
        </figure>
    )
}

/* =========================================================
   TABLE OF CONTENTS
   ========================================================= */

function TableOfContents({
    headings,
    articleId,
}) {
    const [activeId, setActiveId] =
        useState('')
    const [contentsOpen, setContentsOpen] = useState(true)

    useEffect(() => {
        if (headings.length === 0) {
            return undefined
        }

        let frame = 0

        function updateActiveHeading() {
            let current =
                headings[0]?.id ?? ''

            headings.forEach((heading) => {
                const element =
                    document.getElementById(
                        heading.id
                    )

                if (
                    element &&
                    element.getBoundingClientRect().top <= 150
                ) {
                    current = heading.id
                }
            })

            setActiveId(current)
        }

        function scheduleUpdate() {
            window.cancelAnimationFrame(
                frame
            )

            frame =
                window.requestAnimationFrame(
                    updateActiveHeading
                )
        }

        window.addEventListener(
            'scroll',
            scheduleUpdate,
            { passive: true }
        )

        window.addEventListener(
            'resize',
            scheduleUpdate
        )

        scheduleUpdate()

        return () => {
            window.cancelAnimationFrame(
                frame
            )

            window.removeEventListener(
                'scroll',
                scheduleUpdate
            )

            window.removeEventListener(
                'resize',
                scheduleUpdate
            )
        }
    }, [
        headings,
        articleId,
    ])

    if (headings.length < 2) {
        return null
    }

    return (
        <nav
            className="sue-article-toc sue-v2-journal-toc"
            data-expanded={contentsOpen}
            aria-label="Table of contents"
        >
            <h2>
                <List
                    size={19}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

                In This Article
            </h2>

            <button type="button" className="sue-v2-contents-toggle"
                aria-expanded={contentsOpen} aria-controls="journal-chapter-list"
                onClick={() => setContentsOpen((open) => !open)}>
                <List size={18} aria-hidden="true" />
                {contentsOpen ? 'Hide article contents' : 'Show article contents'}
            </button>
            <ol id="journal-chapter-list">
                {headings.map((heading) => (
                    <li
                        key={heading.id}
                        className={
                            `sue-article-toc-level-${heading.level}`
                        }
                    >
                        <a
                            href={`#${heading.id}`}
                            className={
                                activeId === heading.id
                                    ? 'is-active'
                                    : undefined
                            }
                            aria-current={
                                activeId === heading.id
                                    ? 'location'
                                    : undefined
                            }
                        >
                            {heading.text}
                        </a>
                    </li>
                ))}
            </ol>
        </nav>
    )
}

/* =========================================================
   ARTICLE CONTENT BLOCK RENDERER
   ========================================================= */

function ArticleContentBlock({
    block,
}) {
    switch (block.type) {
        case 'heading': {
            const Heading =
                `h${block.level}`

            return (
                <Heading id={block.id}>
                    {block.text}
                </Heading>
            )
        }

        case 'paragraph':
            return (
                <p>{block.text}</p>
            )

        case 'quote':
            return (
                <blockquote className="sue-article-quote">
                    <p>{block.text}</p>

                    {block.attribution && (
                        <cite>
                            {block.attribution}
                        </cite>
                    )}
                </blockquote>
            )

        case 'list': {
            const ListElement =
                block.ordered
                    ? 'ol'
                    : 'ul'

            return (
                <ListElement>
                    {block.items.map(
                        (item, index) => (
                            <li key={index}>
                                {item}
                            </li>
                        )
                    )}
                </ListElement>
            )
        }

        case 'image':
            return (
                <ArticleImage
                    image={block.image}
                    alt={block.alt}
                    caption={block.caption}
                />
            )

        case 'callout':
            return (
                <aside className="sue-article-callout">
                    <Leaf
                        size={23}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />

                    <div>
                        {block.title && (
                            <strong>
                                {block.title}
                            </strong>
                        )}

                        <p>{block.text}</p>
                    </div>
                </aside>
            )

        case 'divider':
            return <hr />

        case 'link':
            return (
                <p>
                    {block.url.startsWith('/') ? (
                        <Link to={block.url}>
                            {block.text}
                        </Link>
                    ) : (
                        <a
                            href={block.url}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {block.text}
                        </a>
                    )}
                </p>
            )

        default:
            return null
    }
}

/* =========================================================
   ARTICLE SHARING
   ========================================================= */

function ArticleSharing({
    article,
}) {
    const [status, setStatus] =
        useState('')

    const [manualCopy, setManualCopy] =
        useState(false)

    const inputRef = useRef(null)
    const timerRef = useRef(null)

    const articleUrl = new URL(
        `/blog/${encodeURIComponent(article.slug)}`,
        window.location.origin
    ).href

    useEffect(() => {
        return () => {
            window.clearTimeout(
                timerRef.current
            )
        }
    }, [])

    useEffect(() => {
        if (manualCopy) {
            inputRef.current?.focus()
            inputRef.current?.select()
        }
    }, [manualCopy])

    function announce(message) {
        window.clearTimeout(
            timerRef.current
        )

        setStatus(message)

        timerRef.current =
            window.setTimeout(() => {
                setStatus('')
            }, 3500)
    }

    async function copyLink() {
        try {
            if (!navigator.clipboard) {
                throw new Error(
                    'Clipboard unavailable'
                )
            }

            await navigator.clipboard.writeText(
                articleUrl
            )

            setManualCopy(false)
            announce('Link copied')
        } catch {
            setManualCopy(true)

            announce(
                'Select and copy the article link.'
            )
        }
    }

    async function shareArticle() {
        if (
            typeof navigator.share !==
            'function'
        ) {
            await copyLink()
            return
        }

        try {
            await navigator.share({
                title: article.title,
                text: article.excerpt,
                url: articleUrl,
            })
        } catch (error) {
            if (
                error?.name !== 'AbortError'
            ) {
                await copyLink()
            }
        }
    }

    const emailUrl =
        `mailto:?subject=${encodeURIComponent(article.title)}&body=${encodeURIComponent(articleUrl)}`

    const copied =
        status === 'Link copied'

    return (
        <section
            className="sue-article-sharing"
            aria-label="Share article"
        >
            <h2>Share This Article</h2>

            <div className="sue-article-share-actions">
                <button
                    type="button"
                    onClick={shareArticle}
                    aria-label="Share article"
                >
                    <Share2
                        size={18}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />

                    <span>Share</span>
                </button>

                <button
                    type="button"
                    onClick={copyLink}
                    aria-label="Copy article link"
                >
                    {copied ? (
                        <Check
                            size={18}
                            aria-hidden="true"
                        />
                    ) : (
                        <Link2
                            size={19}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />
                    )}

                    <span>
                        {copied
                            ? 'Copied'
                            : 'Copy Link'}
                    </span>
                </button>

                <a
                    href={emailUrl}
                    aria-label="Share article by email"
                >
                    <Mail
                        size={18}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />

                    <span>Email</span>
                </a>
            </div>

            {manualCopy && (
                <div className="sue-article-manual-copy">
                    <Copy
                        size={16}
                        aria-hidden="true"
                    />

                    <input
                        ref={inputRef}
                        type="url"
                        value={articleUrl}
                        readOnly
                        aria-label="Article link"
                        onFocus={(event) =>
                            event.target.select()
                        }
                    />
                </div>
            )}

            <p
                className="sue-article-share-status"
                role="status"
                aria-live="polite"
            >
                {status}
            </p>
        </section>
    )
}

/* =========================================================
   ARTICLE TAGS
   ========================================================= */

function ArticleTags({ tags }) {
    if (tags.length === 0) {
        return null
    }

    return (
        <section
            className="sue-article-tags"
            aria-label="Article topics"
        >
            <h2>Topics</h2>

            <div>
                {tags.map((tag) => (
                    <Link
                        key={tag.slug}
                        to={`/blog?search=${encodeURIComponent(tag.name)}`}
                    >
                        {tag.name}
                    </Link>
                ))}
            </div>
        </section>
    )
}

/* =========================================================
   AUTHOR BIOGRAPHY
   ========================================================= */

function AuthorBiography({
    author,
}) {
    if (
        !author ||
        !author.biography
    ) {
        return null
    }

    return (
        <section className="sue-article-author-bio">
            <AuthorAvatar
                author={author}
                large
            />

            <div className="sue-article-author-bio-content">
                <span className="sue-article-eyebrow">
                    ABOUT THE AUTHOR
                </span>

                <h2>{author.name}</h2>

                {author.role && (
                    <span className="sue-article-author-role">
                        {author.role}
                    </span>
                )}

                <p>
                    {author.biography}
                </p>
            </div>
        </section>
    )
}

/* =========================================================
   EDUCATIONAL NOTICE
   ========================================================= */

function EducationalNotice({
    text,
}) {
    if (!text) {
        return null
    }

    return (
        <aside className="sue-article-educational-notice">
            <Leaf
                size={21}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <div>
                <strong>
                    A Note from SUE
                </strong>

                <p>{text}</p>
            </div>
        </aside>
    )
}

/* =========================================================
   RELATED ARTICLES
   ========================================================= */

function RelatedArticles({
    related,
    settings,
}) {
    if (
        !related.isLoading &&
        !related.error &&
        related.articles.length === 0
    ) {
        return null
    }

    return (
        <section
            className="sue-article-related"
            aria-labelledby="related-articles-heading"
        >
            <div className="sue-article-container">
                <div className="sue-article-related-heading">
                    <div>
                        <span className="sue-article-eyebrow">
                            MORE FROM THE JOURNAL
                        </span>

                        <h2 id="related-articles-heading">
                            {settings.relatedHeading}
                        </h2>

                        <p>
                            {settings.relatedDescription}
                        </p>
                    </div>

                    <Link
                        to="/blog"
                        className="sue-article-text-link"
                    >
                        View All Articles

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </Link>
                </div>

                <BlogGrid
                    articles={related.articles}
                    isLoading={related.isLoading}
                    error={related.error}
                    onRetry={related.retry}
                    settings={{
                        columns: 3,
                        showToolbar: false,
                        showPagination: false,
                        showAuthor: false,
                        showCategory: true,
                        showDate: true,
                        showReadingTime: true,
                        showExcerpt: true,
                        excerptLength: 130,
                        skeletonCount: 3,
                    }}
                />
            </div>
        </section>
    )
}

/* =========================================================
   COMMUNITY SECTION
   ========================================================= */

function CommunitySection({
    settings,
}) {
    return (
        <section className="sue-article-community">
            <div className="sue-article-community-inner">
                <div
                    className="sue-article-community-icon"
                    aria-hidden="true"
                >
                    <BookOpen
                        size={43}
                        strokeWidth={1.2}
                    />

                    <Leaf
                        size={23}
                        strokeWidth={1.3}
                    />
                </div>

                <div>
                    <span className="sue-article-eyebrow">
                        BOOKS · WELLNESS · GROWTH
                    </span>

                    <h2>
                        {settings.communityHeading}
                    </h2>

                    <p>
                        {settings.communityDescription}
                    </p>

                    <div className="sue-article-community-actions">
                        <Link
                            to="/books"
                            className="sue-article-primary-button"
                        >
                            Explore Books

                            <ArrowRight
                                size={17}
                                aria-hidden="true"
                            />
                        </Link>

                        <Link
                            to="/programs"
                            className="sue-article-secondary-button"
                        >
                            Discover Programs
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function ArticleSkeleton() {
    return (
        <div
            className="sue-article-skeleton"
            role="status"
            aria-label="Loading article"
        >
            <div className="sue-article-skeleton-header">
                <span />
                <span />
                <span />
                <span />
            </div>

            <div className="sue-article-skeleton-image" />

            <div className="sue-article-skeleton-body">
                {Array.from(
                    { length: 8 },
                    (_, index) => (
                        <span key={index} />
                    )
                )}
            </div>
        </div>
    )
}

/* =========================================================
   ERROR AND NOT FOUND STATES
   ========================================================= */

function ArticleError({
    notFound,
    onRetry,
}) {
    const StateIcon =
        notFound
            ? BookOpen
            : CircleAlert

    return (
        <section
            className="sue-article-error"
            role={notFound ? undefined : 'alert'}
        >
            <div className="sue-article-error-icon">
                <StateIcon
                    size={40}
                    strokeWidth={1.3}
                    aria-hidden="true"
                />
            </div>

            <h1>
                {notFound
                    ? 'Article Not Found'
                    : 'Unable to Load Article'}
            </h1>

            <p>
                {notFound
                    ? 'This article may have been moved, removed or is no longer available.'
                    : 'Something went wrong while loading this article. Please try again.'}
            </p>

            <div className="sue-article-error-actions">
                {!notFound && (
                    <button
                        type="button"
                        className="sue-article-primary-button"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <Link
                    to="/blog"
                    className="sue-article-secondary-button"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to Journal
                </Link>
            </div>
        </section>
    )
}

/* =========================================================
   ARTICLE READING VIEW
   ========================================================= */

function ArticleReadingView({
    article,
    providedSettings,
}) {
    const contentRef = useRef(null)
    const [readingSize, setReadingSize] = useState('standard')

    const settings = {
        ...DEFAULT_SETTINGS,
        ...article.settings,
        ...(providedSettings ?? {}),
    }

    const headings = useMemo(
        () => article.blocks.filter(
            (block) =>
                block.type === 'heading'
        ),
        [article.blocks]
    )

    const requestedLimit = Number(
        settings.relatedArticlesLimit
    )

    const relatedLimit =
        Number.isSafeInteger(requestedLimit) &&
            requestedLimit > 0
            ? Math.min(requestedLimit, 12)
            : 3

    const related = useRelatedArticles(
        article.slug,
        relatedLimit,
        settings.showRelatedArticles !== false
    )

    const progress = useReadingProgress(
        contentRef,
        article.id,
        settings.showReadingProgress !== false
    )

    const showTableOfContents =
        settings.showTableOfContents !== false &&
        headings.length >= 2

    useArticleSeo(article)

    return (
        <>
            {settings.showReadingProgress !== false && (
                <ReadingProgress
                    progress={progress}
                />
            )}

            <div className="sue-article-container">
                {settings.showBreadcrumbs !== false && (
                    <ArticleBreadcrumbs
                        article={article}
                    />
                )}

                <article className="sue-article sue-v2-journal-article">
                    <div className={[
                        'sue-v2-journal-article-hero',
                        settings.showFeaturedImage !== false && article.image ? 'has-image' : '',
                    ].filter(Boolean).join(' ')}>
                    <ArticleHeader
                        article={article}
                        settings={settings}
                    />

                    {settings.showFeaturedImage !== false &&
                        article.image && (
                            <ArticleImage
                                image={article.image}
                                alt={article.imageAlt}
                                caption={
                                    settings.showImageCaption !== false
                                        ? article.imageCaption
                                        : ''
                                }
                                featured
                            />
                        )}
                    </div>

                    <div
                        className={[
                            'sue-article-reading-layout',

                            showTableOfContents
                                ? 'sue-article-reading-layout--with-sidebar'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {showTableOfContents && (
                            <aside className="sue-article-sidebar">
                                <TableOfContents
                                    headings={headings}
                                    articleId={article.id}
                                />
                            </aside>
                        )}

                        <div className="sue-article-main-content">
                            {article.blocks.length > 0 && (
                                <div className="sue-v2-reading-tools">
                                    <span>Reading preferences</span>
                                    <div role="group" aria-label="Article text size">
                                        {[
                                            ['standard', 'Standard'],
                                            ['large', 'Large'],
                                            ['extra-large', 'Extra large'],
                                        ].map(([value, label]) => (
                                            <button key={value} type="button"
                                                aria-pressed={readingSize === value}
                                                onClick={() => setReadingSize(value)}>{label}</button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <div
                                ref={contentRef}
                                className="sue-article-prose"
                                data-reading-size={readingSize}
                            >
                                {article.blocks.length > 0 ? (
                                    article.blocks.map(
                                        (block) => (
                                            <ArticleContentBlock
                                                key={block.key}
                                                block={block}
                                            />
                                        )
                                    )
                                ) : (
                                    <p className="sue-article-content-unavailable">
                                        The full article content is currently unavailable.
                                    </p>
                                )}
                            </div>

                            {settings.showEducationalNotice !== false && (
                                <EducationalNotice
                                    text={
                                        settings.educationalNotice
                                    }
                                />
                            )}

                            {settings.showTags !== false && (
                                <ArticleTags
                                    tags={article.tags}
                                />
                            )}

                            {settings.showSharing !== false && (
                                <ArticleSharing
                                    article={article}
                                />
                            )}

                            {settings.showAuthorBiography !== false && (
                                <AuthorBiography
                                    author={article.author}
                                />
                            )}

                            <div className="sue-article-bottom-navigation">
                                <Link
                                    to="/blog"
                                    className="sue-article-text-link"
                                >
                                    <ArrowLeft
                                        size={17}
                                        aria-hidden="true"
                                    />

                                    Back to All Articles
                                </Link>
                            </div>
                        </div>
                    </div>
                </article>
            </div>

            {settings.showRelatedArticles !== false && (
                <RelatedArticles
                    related={related}
                    settings={settings}
                />
            )}

            {settings.showCommunitySection !== false && (
                <CommunitySection
                    settings={settings}
                />
            )}
        </>
    )
}

/* =========================================================
   MAIN ARTICLE PAGE
   ========================================================= */

export default function ArticlePage({
    settings,
}) {
    const { slug } = useParams()

    const {
        article,
        error,
        notFound,
        isLoading,
        retry,
    } = useArticle(slug)

    return (
        <div className="sue-article-page sue-v2-journal-reading-page">
            {isLoading ? (
                <ArticleSkeleton />
            ) : error || notFound || !article ? (
                <ArticleError
                    notFound={notFound}
                    onRetry={retry}
                />
            ) : (
                <ArticleReadingView
                    key={article.slug}
                    article={article}
                    providedSettings={settings}
                />
            )}
        </div>
    )
}
