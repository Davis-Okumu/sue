
/* =========================================================
   SUE — BLOG MOCK DATA
   Books • Wellness • Growth
   ========================================================= */

/* =========================================================
   BLOG CATEGORIES
   ========================================================= */

export const blogCategories = [
    {
        id: 1,
        name: 'Mindful Living',
        slug: 'mindful-living',
        description:
            'Everyday practices for intentional and balanced living.',
        image: '/images/blog/categories/mindful-living.webp',
        status: 'active',
        isActive: true,
        isVisible: true,
        sortOrder: 10,
    },
    {
        id: 2,
        name: 'Personal Growth',
        slug: 'personal-growth',
        description:
            'Explore self-awareness, learning and personal development.',
        image: '/images/blog/categories/personal-growth.webp',
        status: 'active',
        isActive: true,
        isVisible: true,
        sortOrder: 20,
    },
    {
        id: 3,
        name: 'Mental Wellbeing',
        slug: 'mental-wellbeing',
        description:
            'Educational resources for emotional wellbeing and everyday support.',
        image: '/images/blog/categories/mental-wellbeing.webp',
        status: 'active',
        isActive: true,
        isVisible: true,
        sortOrder: 30,
    },
    {
        id: 4,
        name: 'Books & Reading',
        slug: 'books-reading',
        description:
            'Reading inspiration, book recommendations and literary reflections.',
        image: '/images/blog/categories/books-reading.webp',
        status: 'active',
        isActive: true,
        isVisible: true,
        sortOrder: 40,
    },
    {
        id: 5,
        name: 'Journaling & Reflection',
        slug: 'journaling-reflection',
        description:
            'Thoughtful writing prompts and reflective practices.',
        image: '/images/blog/categories/journaling.webp',
        status: 'active',
        isActive: true,
        isVisible: true,
        sortOrder: 50,
    },
    {
        id: 6,
        name: 'Lifestyle & Balance',
        slug: 'lifestyle-balance',
        description:
            'Practical ideas for creating sustainable everyday routines.',
        image: '/images/blog/categories/lifestyle.webp',
        status: 'active',
        isActive: true,
        isVisible: true,
        sortOrder: 60,
    },
]

/* =========================================================
   BLOG AUTHORS
   ========================================================= */

export const blogAuthors = [
    {
        id: 1,
        name: 'SUE Editorial',
        slug: 'sue-editorial',

        role: 'Editorial Team',

        biography:
            'The SUE editorial team explores books, mindful living, personal growth and everyday wellbeing through accessible educational content.',

        image: '',

        status: 'active',
        isActive: true,
        isVisible: true,

        socialLinks: [],
    },
]

/* =========================================================
   BLOG TAGS
   ========================================================= */

export const blogTags = [
    {
        id: 1,
        name: 'Mindfulness',
        slug: 'mindfulness',
    },
    {
        id: 2,
        name: 'Self-Care',
        slug: 'self-care',
    },
    {
        id: 3,
        name: 'Personal Growth',
        slug: 'personal-growth',
    },
    {
        id: 4,
        name: 'Reading',
        slug: 'reading',
    },
    {
        id: 5,
        name: 'Books',
        slug: 'books',
    },
    {
        id: 6,
        name: 'Journaling',
        slug: 'journaling',
    },
    {
        id: 7,
        name: 'Reflection',
        slug: 'reflection',
    },
    {
        id: 8,
        name: 'Wellbeing',
        slug: 'wellbeing',
    },
    {
        id: 9,
        name: 'Healthy Habits',
        slug: 'healthy-habits',
    },
    {
        id: 10,
        name: 'Daily Routines',
        slug: 'daily-routines',
    },
    {
        id: 11,
        name: 'Emotional Awareness',
        slug: 'emotional-awareness',
    },
    {
        id: 12,
        name: 'Work-Life Balance',
        slug: 'work-life-balance',
    },
    {
        id: 13,
        name: 'Community',
        slug: 'community',
    },
    {
        id: 14,
        name: 'Learning',
        slug: 'learning',
    },
    {
        id: 15,
        name: 'Rest',
        slug: 'rest',
    },
].map((tag) => ({
    ...tag,
    status: 'active',
    isActive: true,
    isVisible: true,
}))

/* =========================================================
   RELATIONSHIP HELPERS
   ========================================================= */

function findCategory(slug) {
    return blogCategories.find(
        (category) => category.slug === slug
    ) ?? null
}

function findAuthor(slug) {
    return blogAuthors.find(
        (author) => author.slug === slug
    ) ?? null
}

function findTags(slugs = []) {
    return slugs
        .map((slug) =>
            blogTags.find(
                (tag) => tag.slug === slug
            )
        )
        .filter(Boolean)
}

/* =========================================================
   DEFAULT ARTICLE SETTINGS
   ========================================================= */

export const defaultArticleSettings = {
    showAuthor: true,
    showAuthorBiography: true,
    showPublishedDate: true,
    showUpdatedDate: false,
    showReadingTime: true,
    showCategory: true,
    showTags: true,
    showFeaturedImage: true,
    showTableOfContents: true,
    showShareButtons: true,
    showRelatedArticles: true,
    showNewsletter: true,
    showComments: false,
    showWellbeingNotice: false,
    relatedArticlesLimit: 3,
}

/* =========================================================
   ARTICLE CONTENT HELPERS
   ========================================================= */

function heading(text, level = 2) {
    return {
        type: 'heading',
        level,
        text,
    }
}

function paragraph(text) {
    return {
        type: 'paragraph',
        text,
    }
}

function list(items, ordered = false) {
    return {
        type: 'list',
        ordered,
        items,
    }
}

function callout(title, text) {
    return {
        type: 'callout',
        title,
        text,
    }
}

function link(text, url) {
    return {
        type: 'link',
        text,
        url,
    }
}

function calculateReadingTime(blocks) {
    const text = blocks
        .map((block) => [
            block.title,
            block.text,
            ...(block.items ?? []),
        ].filter(Boolean).join(' '))
        .join(' ')
        .trim()

    return text
        ? Math.max(
            1,
            Math.ceil(
                text.split(/\s+/).length / 220
            )
        )
        : null
}

/* =========================================================
   ARTICLE FACTORY
   ========================================================= */

function createArticle({
    id,
    slug,
    title,
    excerpt,
    categorySlug,
    authorSlug = 'sue-editorial',
    tagSlugs = [],
    image = '',
    imageAlt = '',
    imageCaption = '',
    publishedAt,
    updatedAt = null,
    featured = false,
    sortOrder = 0,
    status = 'published',
    contentBlocks = [],
    settings = {},
    seo = {},
}) {
    const category = findCategory(
        categorySlug
    )

    const author = findAuthor(
        authorSlug
    )

    const tags = findTags(
        tagSlugs
    )

    const readingTimeMinutes =
        calculateReadingTime(contentBlocks)

    return {
        id,
        slug,
        title,
        excerpt,

        summary: excerpt,
        description: excerpt,

        categoryId: category?.id ?? null,
        category,
        categoryName: category?.name ?? '',
        categorySlug: category?.slug ?? '',

        authorId: author?.id ?? null,
        author,
        authorName: author?.name ?? '',
        authorSlug: author?.slug ?? '',

        tags,

        image,
        imageUrl: image,
        coverImage: image,

        featuredImage: image
            ? {
                url: image,
                alt: imageAlt,
                caption: imageCaption,
            }
            : null,

        imageAlt,
        imageCaption,

        contentBlocks,
        content: contentBlocks,

        publishedAt,
        updatedAt,
        date: publishedAt,

        readingTimeMinutes,
        readingTime: readingTimeMinutes,

        featured,
        isFeatured: featured,

        status,
        isPublished: status === 'published',
        isVisible: status === 'published',

        viewCount: 0,
        views: 0,

        sortOrder,

        settings: {
            ...defaultArticleSettings,
            ...settings,
        },

        seo: {
            title: `${title} | SUE`,
            description: excerpt,
            image,
            keywords: tags.map(
                (tag) => tag.name
            ),
            ...seo,
        },
    }
}

/* =========================================================
   ARTICLE COLLECTION
   ========================================================= */

export const articles = [

    /* =====================================================
       ARTICLE 01 — MINDFUL LIVING
       ===================================================== */

    createArticle({
        id: 1,

        slug:
            'five-simple-habits-for-mindful-living',

        title:
            'Five Simple Habits for Mindful Living',

        excerpt:
            'Discover small, intentional habits that can help you create more space for awareness, reflection and balance in everyday life.',

        categorySlug: 'mindful-living',

        tagSlugs: [
            'mindfulness',
            'healthy-habits',
            'daily-routines',
            'reflection',
        ],

        image:
            '/images/blog/mindful-living.webp',

        imageAlt:
            'A peaceful reading space with a journal and a cup of tea',

        publishedAt:
            '2026-11-20T08:00:00+03:00',

        featured: true,
        sortOrder: 10,

        contentBlocks: [
            paragraph(
                'Mindful living is about paying attention to everyday experiences with curiosity and awareness. It does not require a perfect routine or a completely quiet environment.'
            ),

            heading(
                '1. Begin Your Day Intentionally'
            ),

            paragraph(
                'Before becoming occupied with daily responsibilities, consider what matters to you that day. A simple intention can provide a useful starting point.'
            ),

            heading(
                '2. Give Everyday Activities Your Attention'
            ),

            paragraph(
                'Notice the details of ordinary activities such as reading, preparing a meal or taking a walk. You do not need to turn every activity into an exercise.'
            ),

            heading(
                '3. Make Time for Reading'
            ),

            paragraph(
                'Reading can offer an opportunity to explore new ideas and enjoy time away from constant notifications. Choose something that interests you rather than setting demanding reading targets.'
            ),

            heading(
                '4. Reflect Without Judgement'
            ),

            paragraph(
                'Consider what you enjoyed, what challenged you and what you learned. Reflection can be useful without requiring you to evaluate every decision.'
            ),

            heading(
                '5. Allow Time for Rest'
            ),

            paragraph(
                'Rest is a normal part of everyday life. Make room for enjoyable activities, supportive relationships and sufficient sleep.'
            ),

            callout(
                'Start Small',
                'Choose a habit that fits comfortably into your existing routine. There is no need to introduce every habit at once.'
            ),

            link(
                'Explore Our Wellness Programs',
                '/programs'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 02 — BOOKS AND PERSONAL GROWTH
       ===================================================== */

    createArticle({
        id: 2,

        slug:
            'books-that-inspire-personal-growth',

        title:
            'Books That Inspire Personal Growth',

        excerpt:
            'Explore how thoughtful reading can introduce new perspectives, encourage curiosity and support lifelong learning.',

        categorySlug: 'personal-growth',

        tagSlugs: [
            'books',
            'reading',
            'personal-growth',
            'learning',
        ],

        image:
            '/images/blog/personal-growth-books.webp',

        imageAlt:
            'A collection of books arranged on a wooden table',

        publishedAt:
            '2026-11-17T08:00:00+03:00',

        featured: true,
        sortOrder: 20,

        contentBlocks: [
            paragraph(
                'Books offer opportunities to encounter unfamiliar ideas, understand different experiences and reflect on our own perspectives.'
            ),

            heading(
                'Read Beyond Your Usual Interests'
            ),

            paragraph(
                'Exploring different genres can introduce you to new ways of thinking. Fiction, biographies, history and educational books each offer something different.'
            ),

            heading(
                'Choose Books That Encourage Reflection'
            ),

            paragraph(
                'A useful book does not necessarily provide all the answers. Sometimes its greatest value is the questions it encourages you to consider.'
            ),

            heading(
                'Build a Personal Reading List'
            ),

            list([
                'Choose subjects you genuinely enjoy.',
                'Include different authors and perspectives.',
                'Keep a record of books you would like to explore.',
                'Share recommendations with friends or reading groups.',
            ]),

            heading(
                'Apply Ideas Thoughtfully'
            ),

            paragraph(
                'Not every suggestion in a book will suit your circumstances. Consider the context, evidence and relevance of an idea before applying it.'
            ),

            callout(
                'Reading Is Personal',
                'Enjoying a book is a worthwhile experience in itself. Reading does not always need to serve a productivity or self-improvement goal.'
            ),

            link(
                'Browse Our Book Collection',
                '/books'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 03 — MENTAL WELLBEING
       ===================================================== */

    createArticle({
        id: 3,

        slug:
            'making-space-for-your-mental-wellbeing',

        title:
            'Making Space for Your Mental Wellbeing',

        excerpt:
            'Explore practical ways to make room for rest, supportive relationships and emotional awareness in everyday life.',

        categorySlug: 'mental-wellbeing',

        tagSlugs: [
            'wellbeing',
            'self-care',
            'emotional-awareness',
            'rest',
            'community',
        ],

        image:
            '/images/blog/mental-wellbeing.webp',

        imageAlt:
            'A comfortable chair beside a window with books and plants',

        publishedAt:
            '2026-11-14T08:00:00+03:00',

        featured: true,
        sortOrder: 30,

        settings: {
            showWellbeingNotice: true,
        },

        contentBlocks: [
            paragraph(
                'Mental wellbeing is influenced by many factors, including relationships, responsibilities, physical health and the environments in which we live.'
            ),

            heading(
                'Recognise Your Everyday Needs'
            ),

            paragraph(
                'Regular meals, sufficient sleep, enjoyable activities and meaningful connections are important parts of everyday wellbeing.'
            ),

            heading(
                'Stay Connected'
            ),

            paragraph(
                'Spending time with people you trust can provide opportunities for conversation, companionship and mutual support.'
            ),

            heading(
                'Create Flexible Routines'
            ),

            paragraph(
                'A routine can provide structure, but it should also allow for unexpected responsibilities, changing circumstances and time to rest.'
            ),

            heading(
                'Know When to Seek Support'
            ),

            paragraph(
                'If emotional difficulties persist or interfere with everyday activities, speaking with a qualified healthcare professional can help you understand the support available.'
            ),

            callout(
                'Educational Information',
                'This article provides general wellbeing information and is not a substitute for professional mental health care.'
            ),

            link(
                'Learn More About SUE',
                '/about'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 04 — JOURNALING
       ===================================================== */

    createArticle({
        id: 4,

        slug:
            'getting-started-with-reflective-journaling',

        title:
            'Getting Started with Reflective Journaling',

        excerpt:
            'Learn how to begin a flexible journaling practice using simple prompts and everyday observations.',

        categorySlug: 'journaling-reflection',

        tagSlugs: [
            'journaling',
            'reflection',
            'personal-growth',
            'emotional-awareness',
        ],

        image:
            '/images/blog/reflective-journaling.webp',

        imageAlt:
            'An open notebook and pen on a desk',

        publishedAt:
            '2026-11-10T08:00:00+03:00',

        sortOrder: 40,

        contentBlocks: [
            paragraph(
                'Journaling is a flexible way to record experiences, explore ideas and preserve memories. There is no single correct way to keep a journal.'
            ),

            heading(
                'Choose a Format That Works for You'
            ),

            paragraph(
                'You can use a notebook, a digital document or short notes. Choose a format that is convenient and comfortable.'
            ),

            heading(
                'Simple Prompts to Explore'
            ),

            list([
                'What did I enjoy today?',
                'What is something new I learned?',
                'What am I looking forward to?',
                'What would I like to understand better?',
                'Who or what made my day easier?',
            ]),

            heading(
                'Keep Your Practice Flexible'
            ),

            paragraph(
                'You do not need to write every day or complete a certain number of pages. Your journal can develop naturally alongside your interests.'
            ),

            callout(
                'Respect Your Privacy',
                'Only record information you feel comfortable keeping, and choose an appropriate place to store your journal.'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 05 — READING ROUTINES
       ===================================================== */

    createArticle({
        id: 5,

        slug:
            'creating-a-reading-routine-you-enjoy',

        title:
            'Creating a Reading Routine You Enjoy',

        excerpt:
            'Make reading an enjoyable part of everyday life without unnecessary pressure or demanding targets.',

        categorySlug: 'books-reading',

        tagSlugs: [
            'reading',
            'books',
            'daily-routines',
            'healthy-habits',
        ],

        image:
            '/images/blog/reading-routine.webp',

        imageAlt:
            'An open book beside a warm cup of coffee',

        publishedAt:
            '2026-11-06T08:00:00+03:00',

        sortOrder: 50,

        contentBlocks: [
            paragraph(
                'A reading routine can be as simple as keeping an interesting book nearby and making time for it when your schedule allows.'
            ),

            heading(
                'Choose Books You Look Forward to Reading'
            ),

            paragraph(
                'Start with topics, stories and authors that capture your interest. You are allowed to change books when something is not enjoyable.'
            ),

            heading(
                'Create a Comfortable Reading Space'
            ),

            paragraph(
                'Good lighting, a comfortable seat and fewer unnecessary distractions can make reading more pleasant.'
            ),

            heading(
                'Explore Different Reading Formats'
            ),

            list([
                'Printed books.',
                'Electronic books.',
                'Audiobooks.',
                'Short stories and essays.',
                'Library collections.',
            ]),

            heading(
                'Enjoy the Experience'
            ),

            paragraph(
                'Rather than comparing your reading progress with other people, focus on the stories and ideas you enjoy discovering.'
            ),

            link(
                'Find Your Next Read',
                '/books'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 06 — DAILY BALANCE
       ===================================================== */

    createArticle({
        id: 6,

        slug:
            'finding-balance-in-a-busy-week',

        title:
            'Finding Balance in a Busy Week',

        excerpt:
            'Explore realistic ways to organise responsibilities while leaving room for rest, hobbies and meaningful connections.',

        categorySlug: 'lifestyle-balance',

        tagSlugs: [
            'work-life-balance',
            'daily-routines',
            'rest',
            'wellbeing',
        ],

        image:
            '/images/blog/busy-week-balance.webp',

        imageAlt:
            'A weekly planner, notebook and small plant',

        publishedAt:
            '2026-11-02T08:00:00+03:00',

        sortOrder: 60,

        contentBlocks: [
            paragraph(
                'Busy weeks can involve competing responsibilities and unexpected changes. Balance does not mean giving equal time to every activity.'
            ),

            heading(
                'Identify Important Responsibilities'
            ),

            paragraph(
                'Consider which tasks have genuine deadlines and which can be completed later. A realistic plan can make responsibilities easier to organise.'
            ),

            heading(
                'Leave Room for Flexibility'
            ),

            paragraph(
                'Avoid filling every available moment with scheduled tasks. Unexpected events and ordinary breaks are part of daily life.'
            ),

            heading(
                'Make Room for Enjoyable Activities'
            ),

            list([
                'Reading a favourite book.',
                'Spending time with friends or family.',
                'Listening to music.',
                'Enjoying a creative hobby.',
                'Getting sufficient rest.',
            ]),

            heading(
                'Ask for Support When Needed'
            ),

            paragraph(
                'Sharing responsibilities and discussing expectations with people you trust can help when your schedule becomes difficult to manage.'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 07 — SELF-AWARENESS
       ===================================================== */

    createArticle({
        id: 7,

        slug:
            'understanding-your-emotions-through-reflection',

        title:
            'Understanding Your Emotions Through Reflection',

        excerpt:
            'Explore how curiosity and reflection can help you recognise emotions and communicate your experiences.',

        categorySlug: 'mental-wellbeing',

        tagSlugs: [
            'emotional-awareness',
            'reflection',
            'wellbeing',
            'community',
        ],

        image:
            '/images/blog/emotional-awareness.webp',

        imageAlt:
            'A notebook resting beside a window',

        publishedAt:
            '2026-10-28T08:00:00+03:00',

        sortOrder: 70,

        settings: {
            showWellbeingNotice: true,
        },

        contentBlocks: [
            paragraph(
                'Emotions are a normal part of human experience. They can be influenced by events, relationships, expectations and physical needs.'
            ),

            heading(
                'Notice What You Are Experiencing'
            ),

            paragraph(
                'Finding words for your feelings can sometimes make it easier to communicate what you need or understand a situation.'
            ),

            heading(
                'Consider the Context'
            ),

            paragraph(
                'Think about what was happening around you and whether factors such as tiredness, responsibilities or misunderstandings may have influenced your experience.'
            ),

            heading(
                'Communicate With People You Trust'
            ),

            paragraph(
                'Talking with a supportive person can offer another perspective and help you feel heard.'
            ),

            callout(
                'Professional Support',
                'Reflection is an educational practice, not a treatment. A qualified mental health professional can provide appropriate guidance when emotional difficulties become persistent or overwhelming.'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 08 — LEARNING
       ===================================================== */

    createArticle({
        id: 8,

        slug:
            'embracing-lifelong-learning',

        title:
            'Embracing Lifelong Learning',

        excerpt:
            'Discover how curiosity, reading and everyday experiences can create opportunities for continued learning.',

        categorySlug: 'personal-growth',

        tagSlugs: [
            'learning',
            'personal-growth',
            'reading',
            'reflection',
        ],

        image:
            '/images/blog/lifelong-learning.webp',

        imageAlt:
            'Books and handwritten notes on a study table',

        publishedAt:
            '2026-10-24T08:00:00+03:00',

        sortOrder: 80,

        contentBlocks: [
            paragraph(
                'Learning extends beyond formal education. Conversations, books, creative activities and everyday experiences can all introduce new knowledge.'
            ),

            heading(
                'Follow Your Curiosity'
            ),

            paragraph(
                'Choose a question or subject that interests you and explore it through reliable resources.'
            ),

            heading(
                'Learn From Different Perspectives'
            ),

            paragraph(
                'Engaging with different viewpoints can broaden your understanding and encourage thoughtful discussion.'
            ),

            heading(
                'Explore Different Ways to Learn'
            ),

            list([
                'Read books and educational articles.',
                'Attend suitable workshops.',
                'Explore creative projects.',
                'Discuss ideas with other learners.',
                'Visit libraries and educational spaces.',
            ]),

            heading(
                'Enjoy the Process'
            ),

            paragraph(
                'Learning does not always need to result in a qualification or measurable achievement. Exploring an interesting subject can be rewarding on its own.'
            ),

            link(
                'Explore Books at SUE',
                '/books'
            ),
        ],
    }),

    /* =====================================================
       ARTICLE 09 — COMMUNITY
       ===================================================== */

    createArticle({
        id: 9,

        slug:
            'the-joy-of-reading-together',

        title:
            'The Joy of Reading Together',

        excerpt:
            'Explore how shared reading experiences can encourage conversation, connection and appreciation for different perspectives.',

        categorySlug: 'books-reading',

        tagSlugs: [
            'reading',
            'books',
            'community',
            'learning',
        ],

        image:
            '/images/blog/reading-together.webp',

        imageAlt:
            'Books arranged around a shared reading table',

        publishedAt:
            '2026-10-20T08:00:00+03:00',

        sortOrder: 90,

        contentBlocks: [
            paragraph(
                'Reading is often considered an individual activity, but sharing books and discussing stories can create meaningful opportunities for connection.'
            ),

            heading(
                'Start a Reading Conversation'
            ),

            paragraph(
                'Ask someone about a book they enjoyed or share a recommendation of your own. A conversation does not need to follow a formal structure.'
            ),

            heading(
                'Explore a Reading Group'
            ),

            paragraph(
                'Libraries, schools and community organisations may offer reading groups where people can discuss books in a welcoming environment.'
            ),

            heading(
                'Useful Discussion Questions'
            ),

            list([
                'What interested you most about the book?',
                'Which ideas surprised you?',
                'Did the story introduce a new perspective?',
                'What would you like to discuss further?',
            ]),

            heading(
                'Welcome Different Interpretations'
            ),

            paragraph(
                'People can enjoy the same book for different reasons. Respectful disagreement and curiosity can make reading conversations more interesting.'
            ),

            link(
                'Discover Our Books',
                '/books'
            ),
        ],
    }),
]

/* =========================================================
   COMPATIBILITY EXPORTS
   ========================================================= */

export const blogArticles = articles

export const articleCategories = blogCategories

export const articleAuthors = blogAuthors

export const articleTags = blogTags

export const categories = blogCategories

export const authors = blogAuthors

export const tags = blogTags

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default articles
