
/* =========================================================
   SUE — Books, Wellness & Growth
   Website Content Configuration
   File: src/data/content.js
   ========================================================= */

/* =========================================================
   HOMEPAGE SECTION ORDER
   ========================================================= */

import {
    informationalContent,
    informationalSeo,
    informationalSectionOrder,
} from './informationalContent.js'

export const homeSectionOrder = [
    'hero',
    'benefits',
    'featuredBooks',
    'wellnessPrograms',
    'latestBlog',
    'aboutPreview',
    'newsletter',
]

export const websiteSectionOrder = {
    home: homeSectionOrder,

    ...informationalSectionOrder,
}

/* =========================================================
   WEBSITE CONTENT
   ========================================================= */

export const websiteContent = {
    ...informationalContent,

    home: {

        /* =================================================
           HERO SECTION
           ================================================= */

        hero: {
            id: 'home-hero',

            enabled: true,

            sortOrder: 10,

            eyebrow: '',

            headingFirstLine: 'A Space to Read,',

            headingSecondLine: 'Reflect & Grow.',

            description:
                'Discover inspiring books and meaningful ' +
                'wellness programs to nurture your mind, ' +
                'nourish your soul and enrich your life.',

            image: '/images/hero/hero-main.webp',

            imageAlt:
                'A peaceful reading space with books, ' +
                'coffee, glasses and a leafy plant.',

            imagePosition: 'center',

            imageAlignment: 'right',

            primaryAction: {
                enabled: true,

                label: 'Shop Books',

                path: '/books',

                showIcon: true,
            },

            secondaryAction: {
                enabled: true,

                label: 'Explore Programs',

                path: '/programs',

                showIcon: false,
            },

            showImage: true,

            showOverlay: true,

            showEyebrow: false,

            showPrimaryAction: true,

            showSecondaryAction: true,
        },

        /* =================================================
           STORE BENEFITS
           ================================================= */

        benefits: {
            id: 'home-benefits',

            enabled: true,

            sortOrder: 20,

            heading: 'Why Choose SUE',

            showHeading: false,

            items: [
                {
                    id: 'delivery',

                    enabled: true,

                    sortOrder: 10,

                    icon: 'truck',

                    title: 'Nationwide Delivery',

                    description:
                        'Delivering across Kenya',
                },

                {
                    id: 'payments',

                    enabled: true,

                    sortOrder: 20,

                    icon: 'shield-check',

                    title: 'Secure Payments',

                    description:
                        'Safe and easy checkout',
                },

                {
                    id: 'wellness',

                    enabled: true,

                    sortOrder: 30,

                    icon: 'leaf',

                    title: 'Wellness Focused',

                    description:
                        'Nurture your mind and soul',
                },

                {
                    id: 'community',

                    enabled: true,

                    sortOrder: 40,

                    icon: 'users',

                    title: 'Our Community',

                    description:
                        'Read, reflect and grow together',
                },
            ],
        },

        /* =================================================
           FEATURED BOOKS
           ================================================= */

        featuredBooks: {
            id: 'home-featured-books',

            enabled: true,

            sortOrder: 30,

            eyebrow: 'The SUE Bookshelf',

            heading: 'Featured Books',

            description:
                'Carefully selected reads to inspire, ' +
                'empower and support your personal ' +
                'growth and wellbeing.',

            collectionLabel:
                'Discover your next read',

            actionLabel: 'View All Books',

            actionPath: '/books',

            showAction: true,

            showEyebrow: true,

            showDescription: true,

            showCarouselControls: true,

            showWishlist: true,

            showCategory: false,

            showPrices: true,

            showAddToCart: true,

            limit: 8,

            collection: {
                source: 'featured',

                sort: 'featured',

                selectedIds: [],
            },

            emptyState: {
                heading: 'More Books Coming Soon',

                description:
                    'We are thoughtfully expanding ' +
                    'our collection of inspiring books.',

                actionLabel: 'Explore Books',

                actionPath: '/books',
            },
        },

        /* =================================================
           WELLNESS PROGRAMS
           ================================================= */

        wellnessPrograms: {
            id: 'home-wellness-programs',

            enabled: true,

            sortOrder: 40,

            eyebrow: 'Nurture Your Wellbeing',

            heading: 'Wellness Programs',

            description:
                'Take meaningful steps towards a more ' +
                'mindful and balanced life through our ' +
                'thoughtfully designed wellness programs.',

            actionLabel: 'Explore All Programs',

            actionPath: '/programs',

            showAction: true,

            showEyebrow: true,

            showDescription: true,

            showPrice: false,

            showCategory: false,

            showDate: false,

            showAvailability: false,

            showRegistration: false,

            limit: 3,

            collection: {
                source: 'featured',

                sort: 'featured',

                selectedIds: [],
            },

            emptyState: {
                heading: 'New Programs Coming Soon',

                description:
                    'We are preparing new opportunities ' +
                    'for learning, reflection and wellbeing.',

                actionLabel: 'Get in Touch',

                actionPath: '/contact',
            },
        },

        /* =================================================
           LATEST BLOG ARTICLES
           ================================================= */

        latestBlog: {
            id: 'home-latest-blog',

            enabled: true,

            sortOrder: 50,

            eyebrow: 'The SUE Journal',

            heading: 'From Our Blog',

            description:
                'Find inspiration, thoughtful reflections ' +
                'and practical ideas for reading, wellbeing ' +
                'and personal growth.',

            actionLabel: 'Read Our Blog',

            actionPath: '/blog',

            showAction: true,

            showEyebrow: true,

            showDescription: true,

            showCategory: true,

            showAuthor: false,

            showDate: false,

            showReadingTime: true,

            showExcerpt: true,

            showFeaturedBadge: false,

            limit: 3,

            collection: {
                source: 'latest',

                sort: 'latest',

                selectedIds: [],
            },

            emptyState: {
                heading: 'New Stories Coming Soon',

                description:
                    'Check back soon for new articles, ' +
                    'reflections and reading recommendations.',
            },
        },

        /* =================================================
           ABOUT PREVIEW
           ================================================= */

        aboutPreview: {
            id: 'home-about-preview',

            enabled: true,

            sortOrder: 60,

            eyebrow: 'The Heart Behind SUE',

            heading: 'Meet Sue',

            name: 'Sue',

            subtitle: '',

            description:
                'SUE is a space created for meaningful reading, ' +
                'personal reflection and everyday wellbeing. ' +
                'Through thoughtfully selected books and wellness ' +
                'programs, we hope to encourage a community ' +
                'that reads, reflects and grows together.',

            image: '/images/about/sue-profile.webp',

            imageAlt: 'Portrait of Sue',

            imagePosition: 'center',

            imageAlignment: 'left',

            actionLabel: 'More About Sue',

            actionPath: '/about',

            showAction: true,

            showImage: true,

            showEyebrow: true,

            showDescription: true,
        },

        /* =================================================
           NEWSLETTER
           ================================================= */

        newsletter: {
            id: 'home-newsletter',

            enabled: true,

            sortOrder: 70,

            eyebrow: 'Stay Connected',

            heading: 'Join Our Community',

            description:
                'Receive thoughtful reflections, book recommendations, ' +
                'wellness insights and updates from SUE directly ' +
                'in your inbox.',

            emailLabel: 'Email Address',

            emailPlaceholder:
                'Enter your email address',

            buttonLabel: 'Subscribe',

            submittingLabel: 'Subscribing...',

            consentLabel:
                'I agree to receive newsletter emails from SUE.',

            privacyLabel: 'Privacy Policy',

            privacyPath: '/privacy-policy',

            privacyNote:
                'You can unsubscribe at any time.',

            successHeading:
                'Thank You for Joining Us!',

            successMessage:
                'Please check your inbox to confirm your subscription.',

            duplicateMessage:
                'This email address is already subscribed ' +
                'or awaiting confirmation.',

            showIcon: true,

            showEyebrow: true,

            showDescription: true,

            showPrivacyNote: true,
        },
    },
}

/* =========================================================
   PAGE SEO CONFIGURATION

   Kept separate from section content to preserve
   compatibility with the existing content service.
   ========================================================= */

export const websiteSeo = {
    ...informationalSeo,

    home: {
        title:
            'SUE — Books, Wellness & Growth',

        description:
            'Discover thoughtfully selected books, ' +
            'wellness programs and meaningful reflections ' +
            'for reading, wellbeing and personal growth.',

        keywords: [
            'books Kenya',
            'bookstore Kenya',
            'wellness programs',
            'personal growth',
            'mindfulness',
            'SUE',
        ],

        openGraph: {
            title:
                'SUE — Books, Wellness & Growth',

            description:
                'A space to read, reflect and grow.',

            image:
                '/images/hero/hero-main.webp',

            type: 'website',

            locale: 'en_KE',
        },

        robots: {
            index: true,

            follow: true,
        },
    },

    books: {
        title: 'Shop Books | SUE',

        description:
            'Explore our collection of books on personal ' +
            'growth, mindfulness and everyday wellbeing.',
    },

    programs: {
        title: 'Wellness Programs | SUE',

        description:
            'Discover educational wellness programs ' +
            'that encourage reflection, learning ' +
            'and personal growth.',
    },

    blog: {
        title: 'The SUE Journal | SUE',

        description:
            'Explore articles about books, reading, ' +
            'wellbeing and personal growth.',
    },

    about: {
        title: 'About Us | SUE',

        description:
            'Learn more about SUE and our vision ' +
            'for a community that reads, reflects ' +
            'and grows together.',
    },

    contact: {
        title: 'Contact Us | SUE',

        description:
            'Get in touch with SUE for book enquiries, ' +
            'program information and general support.',
    },
}

/* =========================================================
   CONTENT NORMALIZATION HELPERS
   ========================================================= */

function normalizePageKey(value) {
    return String(value ?? '')
        .trim()
        .toLowerCase()
}

function normalizeSectionKey(value) {
    return String(value ?? '').trim()
}

function hasOwnProperty(object, key) {
    return (
        object != null &&
        Object.prototype.hasOwnProperty.call(
            object,
            key
        )
    )
}

function isContentObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeSortOrder(
    value,
    fallback = 0
) {
    if (value == null || value === '') {
        return fallback
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : fallback
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

/* =========================================================
   GET PAGE CONTENT

   Preserves the existing content service interface.
   ========================================================= */

export function getPageContent(page) {
    const pageKey = normalizePageKey(page)

    if (
        !hasOwnProperty(
            websiteContent,
            pageKey
        )
    ) {
        return null
    }

    return structuredClone(
        websiteContent[pageKey]
    )
}

/* =========================================================
   GET INDIVIDUAL SECTION CONTENT
   ========================================================= */

export function getSectionContent(
    page,
    section
) {
    const pageContent = getPageContent(page)

    const sectionKey = normalizeSectionKey(
        section
    )

    if (
        !pageContent ||
        !hasOwnProperty(
            pageContent,
            sectionKey
        )
    ) {
        return null
    }

    return pageContent[sectionKey]
}

/* =========================================================
   GET PAGE SEO
   ========================================================= */

export function getPageSeo(page) {
    const pageKey = normalizePageKey(page)

    if (
        !hasOwnProperty(
            websiteSeo,
            pageKey
        )
    ) {
        return null
    }

    return structuredClone(
        websiteSeo[pageKey]
    )
}

/* =========================================================
   GET SECTION VISIBILITY
   ========================================================= */

export function isSectionEnabled(
    page,
    section
) {
    const content = getSectionContent(
        page,
        section
    )

    if (!isContentObject(content)) {
        return false
    }

    return isEnabled(content.enabled)
}

/* =========================================================
   GET ENABLED COLLECTION ITEMS

   Used for benefits and other configurable lists.
   ========================================================= */

export function getEnabledContentItems(
    items = []
) {
    if (!Array.isArray(items)) {
        return []
    }

    return structuredClone(
        items
            .filter(
                (item) =>
                    isContentObject(item) &&
                    isEnabled(item.enabled)
            )
            .sort(
                (first, second) =>
                    normalizeSortOrder(
                        first.sortOrder
                    ) -
                    normalizeSortOrder(
                        second.sortOrder
                    )
            )
    )
}

/* =========================================================
   GET ALL PAGE SECTIONS

   Converts the page content object into a sorted
   collection of section definitions.

   Options:
   - includeDisabled: Include hidden sections.
   ========================================================= */

export function getPageSections(
    page,
    options = {}
) {
    const pageKey = normalizePageKey(page)

    const pageContent = getPageContent(pageKey)

    if (!pageContent) {
        return []
    }

    const includeDisabled =
        options.includeDisabled === true

    const reservedKeys = new Set([
        'id',
        'slug',
        'key',
        'seo',
        'metadata',
        'settings',
        'status',
        'enabled',
        'visible',
        'published',
        'version',
        'createdAt',
        'updatedAt',
        'publishedAt',
        'effectiveAt',
        'effectiveDate',
        'isMock',
        'isPreview',
    ])

    const configuredOrder =
        websiteSectionOrder[pageKey] ?? []

    const sectionKeys = [
        ...new Set([
            ...configuredOrder,

            ...Object.keys(pageContent),
        ]),
    ]

    return sectionKeys
        .filter(
            (key) =>
                !reservedKeys.has(key) &&
                hasOwnProperty(pageContent, key)
        )
        .map((key, index) => {
            const rawContent = pageContent[key]

            if (
                !isContentObject(rawContent) &&
                !Array.isArray(rawContent)
            ) {
                return null
            }

            const content = Array.isArray(rawContent)
                ? {
                    id: key,
                    enabled: true,
                    items: rawContent,
                }
                : rawContent

            const status =
                typeof content.status === 'string'
                    ? content.status.toLowerCase()
                    : ''

            const enabled =
                isEnabled(content.enabled) &&
                isEnabled(content.visible) &&
                isEnabled(content.published) &&
                (
                    !status ||
                    status === 'published' ||
                    status === 'active'
                )

            return {
                key,

                id: content.id || key,

                enabled,

                sortOrder: normalizeSortOrder(
                    content.sortOrder,
                    (index + 1) * 10
                ),

                content,
            }
        })
        .filter(Boolean)
        .filter(
            (section) =>
                includeDisabled ||
                section.enabled
        )
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

/* =========================================================
   GET HOMEPAGE SECTIONS
   ========================================================= */

export function getHomeSections(
    options = {}
) {
    return getPageSections(
        'home',
        options
    )
}

/* =========================================================
   GET HOMEPAGE CONTENT

   This structure will be consumed by home.service.js.
   Product, program and article collections will be
   populated through their respective services.
   ========================================================= */

export function getHomeContent(
    options = {}
) {
    return {
        seo: getPageSeo('home'),

        sections: getHomeSections(options),
    }
}
/* =========================================================
   GET AVAILABLE PAGE KEYS
   ========================================================= */

export function getAvailablePageKeys(
    options = {}
) {
    const includeDrafts =
        options.includeDrafts === true

    return Object.entries(websiteContent)
        .filter(([, content]) => {
            if (!isContentObject(content)) {
                return false
            }

            if (includeDrafts) {
                return true
            }

            const status =
                typeof content.status === 'string'
                    ? content.status.toLowerCase()
                    : ''

            return (
                isEnabled(content.enabled) &&
                isEnabled(content.visible) &&
                isEnabled(content.published) &&
                (
                    !status ||
                    status === 'published' ||
                    status === 'active'
                )
            )
        })
        .map(([key]) => key)
}

/* =========================================================
   CHECK PAGE CONTENT AVAILABILITY
   ========================================================= */

export function hasPageContent(page) {
    const pageKey = normalizePageKey(page)

    return hasOwnProperty(
        websiteContent,
        pageKey
    )
}

/* =========================================================
   GET CONFIGURED PAGE SECTION ORDER
   ========================================================= */

export function getPageSectionOrder(page) {
    const pageKey = normalizePageKey(page)

    if (
        !hasOwnProperty(
            websiteSectionOrder,
            pageKey
        )
    ) {
        return []
    }

    return structuredClone(
        websiteSectionOrder[pageKey]
    )
}

/* =========================================================
   GET COMPLETE LOCAL PAGE DOCUMENT
   ========================================================= */

export function getLocalPageDocument(
    page,
    options = {}
) {
    const pageKey = normalizePageKey(page)

    const content = getPageContent(pageKey)

    if (!content) {
        return null
    }

    const status =
        typeof content.status === 'string'
            ? content.status.toLowerCase()
            : ''

    const isAvailable =
        isEnabled(content.enabled) &&
        isEnabled(content.visible) &&
        isEnabled(content.published) &&
        (
            !status ||
            status === 'published' ||
            status === 'active'
        )

    if (
        !isAvailable &&
        options.includeDrafts !== true
    ) {
        return null
    }

    return {
        page: pageKey,

        slug: pageKey,

        content,

        sections: getPageSections(
            pageKey,
            options
        ),

        seo: getPageSeo(pageKey),

        metadata: {
            id: content.id ?? null,

            version: content.version ?? null,

            status: content.status ?? null,

            effectiveDate:
                content.effectiveDate ?? null,

            updatedAt:
                content.updatedAt ?? null,

            publishedAt:
                content.publishedAt ?? null,

            isAvailable,

            source: 'development',
        },

        isMock: true,

        isPreview: true,
    }
}
/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default websiteContent


