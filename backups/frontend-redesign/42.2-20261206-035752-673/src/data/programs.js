
/* =========================================================
   SUE — Books, Wellness & Growth
   Temporary Wellness Programs Dataset
   File: src/data/programs.js
   ========================================================= */

export const programs = [
    {
        id: 1,
        slug: 'mindfulness-stress-management',

        title: 'Mindfulness & Stress Management',

        category: 'Mindfulness',

        shortDescription:
            'Learn practical mindfulness techniques and explore ' +
            'healthier ways to manage everyday stress.',

        description:
            'An educational wellness program introducing ' +
            'mindfulness, self-awareness, relaxation and ' +
            'practical approaches to everyday stress management.',

        coverImage:
            '/images/programs/mindfulness.webp',

        imageAlt:
            'A peaceful outdoor mindfulness session.',

        duration: '4 Weeks',
        deliveryFormat: 'online',
        location: null,

        price: 3500,
        currency: 'KES',

        startDate: null,
        endDate: null,
        registrationDeadline: null,

        facilitator: null,

        capacity: 20,
        remainingSlots: 20,

        registrationOpen: false,
        isFeatured: true,
        status: 'active',

        objectives: [
            'Understand the foundations of mindfulness.',
            'Explore everyday stress management techniques.',
            'Develop sustainable self-care routines.',
            'Practice present-moment awareness.',
        ],

        curriculum: [
            {
                title: 'Introduction to Mindfulness',
                duration: 'Week 1',
            },
            {
                title: 'Understanding Everyday Stress',
                duration: 'Week 2',
            },
            {
                title: 'Mindful Living',
                duration: 'Week 3',
            },
            {
                title: 'Building Sustainable Routines',
                duration: 'Week 4',
            },
        ],
    },

    {
        id: 2,
        slug: 'journaling-for-healing',

        title: 'Journaling for Healing',

        category: 'Personal Growth',

        shortDescription:
            'Discover reflective writing as a tool for ' +
            'self-awareness, emotional expression and growth.',

        description:
            'A guided educational journaling program exploring ' +
            'reflective writing, gratitude, personal values ' +
            'and intentional living.',

        coverImage:
            '/images/programs/journaling.webp',

        imageAlt:
            'An open journal and pen beside a cup of tea.',

        duration: '3 Weeks',
        deliveryFormat: 'online',
        location: null,

        price: 2500,
        currency: 'KES',

        startDate: null,
        endDate: null,
        registrationDeadline: null,

        facilitator: null,

        capacity: 25,
        remainingSlots: 25,

        registrationOpen: false,
        isFeatured: true,
        status: 'active',

        objectives: [
            'Explore different journaling techniques.',
            'Develop reflective writing habits.',
            'Practice gratitude and self-awareness.',
            'Create a personal journaling routine.',
        ],

        curriculum: [
            {
                title: 'Getting Started with Journaling',
                duration: 'Week 1',
            },
            {
                title: 'Reflection and Self-Awareness',
                duration: 'Week 2',
            },
            {
                title: 'Building a Journaling Practice',
                duration: 'Week 3',
            },
        ],
    },

    {
        id: 3,
        slug: 'emotional-wellbeing-workshop',

        title: 'Emotional Wellbeing Workshop',

        category: 'Emotional Wellbeing',

        shortDescription:
            'Explore emotional awareness, healthy communication ' +
            'and practical everyday wellbeing skills.',

        description:
            'An interactive educational workshop introducing ' +
            'emotional awareness, personal boundaries, ' +
            'healthy communication and supportive relationships.',

        coverImage:
            '/images/programs/emotional-wellbeing.webp',

        imageAlt:
            'A welcoming workshop room with chairs arranged ' +
            'in a circle.',

        duration: '1 Day',
        deliveryFormat: 'in_person',
        location: 'Nairobi, Kenya',

        price: 3000,
        currency: 'KES',

        startDate: null,
        endDate: null,
        registrationDeadline: null,

        facilitator: null,

        capacity: 15,
        remainingSlots: 15,

        registrationOpen: false,
        isFeatured: true,
        status: 'active',

        objectives: [
            'Explore emotional awareness.',
            'Understand healthy personal boundaries.',
            'Practice supportive communication.',
            'Identify everyday wellbeing habits.',
        ],

        curriculum: [
            {
                title: 'Introduction and Emotional Awareness',
                duration: 'Session 1',
            },
            {
                title: 'Communication and Boundaries',
                duration: 'Session 2',
            },
            {
                title: 'Everyday Wellbeing Practices',
                duration: 'Session 3',
            },
        ],
    },
]

/* =========================================================
   PROGRAM CATEGORIES
   ========================================================= */

export const programCategories = [
    {
        id: 1,
        name: 'Mindfulness',
        slug: 'mindfulness',
    },
    {
        id: 2,
        name: 'Personal Growth',
        slug: 'personal-growth',
    },
    {
        id: 3,
        name: 'Emotional Wellbeing',
        slug: 'emotional-wellbeing',
    },
]

/* =========================================================
   PROGRAM DELIVERY FORMATS
   ========================================================= */

export const programDeliveryFormats = [
    {
        value: 'online',
        label: 'Online',
    },
    {
        value: 'in_person',
        label: 'In Person',
    },
    {
        value: 'hybrid',
        label: 'Hybrid',
    },
]

/* =========================================================
   PROGRAM DATA HELPERS
   ========================================================= */

export function getAllPrograms() {
    return programs.filter((program) =>
        ['active', 'published', 'coming_soon', 'open']
            .includes(program.status)
    )
}

export function getFeaturedPrograms(limit = 3) {
    return getAllPrograms()
        .filter((program) => program.isFeatured)
        .slice(0, limit)
}

export function getProgramBySlug(slug) {
    return getAllPrograms().find(
        (program) => program.slug === slug
    ) || null
}

export function getProgramById(id) {
    return getAllPrograms().find(
        (program) => String(program.id) === String(id)
    ) || null
}

export function isProgramRegistrationOpen(program) {
    if (!program) {
        return false
    }

    const deadline = program.registrationDeadline
        ? new Date(program.registrationDeadline).getTime()
        : null

    const deadlineValid =
        deadline === null ||
        (
            Number.isFinite(deadline) &&
            deadline > Date.now()
        )

    return (
        program.registrationOpen === true &&
        ['active', 'published', 'open']
            .includes(program.status) &&
        (
            program.remainingSlots == null ||
            Number(program.remainingSlots) > 0
        ) &&
        deadlineValid
    )
}

export function getOpenPrograms() {
    return getAllPrograms().filter(
        isProgramRegistrationOpen
    )
}

export function getProgramsByCategory(category) {
    const normalizedCategory = String(category || '')
        .trim()
        .toLowerCase()

    return getAllPrograms().filter((program) => {
        const categoryName =
            program.category.toLowerCase()

        const categorySlug =
            categoryName.replace(/\s+/g, '-')

        return (
            categoryName === normalizedCategory ||
            categorySlug === normalizedCategory
        )
    })
}

export function getProgramsByFormat(format) {
    const normalizedFormat = String(format || '')
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_')

    return getAllPrograms().filter(
        (program) =>
            program.deliveryFormat === normalizedFormat
    )
}

export function searchPrograms(query = '') {
    const normalizedQuery = String(query)
        .trim()
        .toLowerCase()

    if (!normalizedQuery) {
        return getAllPrograms()
    }

    return getAllPrograms().filter((program) => {
        const searchableContent = [
            program.title,
            program.category,
            program.shortDescription,
            program.description,
            program.location,
            program.deliveryFormat,
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()

        return searchableContent.includes(
            normalizedQuery
        )
    })
}

export function getRelatedPrograms(program, limit = 3) {
    if (!program) {
        return []
    }

    const availablePrograms = getAllPrograms().filter(
        (item) => item.id !== program.id
    )

    const relatedPrograms = availablePrograms.filter(
        (item) => item.category === program.category
    )

    const remainingPrograms = availablePrograms.filter(
        (item) => !relatedPrograms.some(
            (related) => related.id === item.id
        )
    )

    return [
        ...relatedPrograms,
        ...remainingPrograms,
    ].slice(0, limit)
}

export default programs
