/* =========================================================
   SUE — Books, Wellness & Growth
   Informational Website Content
   File: src/data/informationalContent.js

   Development content only.
   Business policies require approval before publication.
   ========================================================= */

/* =========================================================
   ABOUT US
   ========================================================= */

const aboutContent = {
    hero: {
        id: 'about-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'THE HEART BEHIND SUE',
        title: 'A Space to Read, Reflect & Grow',
        heading: 'A Space to Read, Reflect & Grow',

        description:
            'Discover the purpose behind SUE and our vision ' +
            'for a community built around meaningful reading, ' +
            'personal growth and everyday wellbeing.',

        image: '/images/about/sue-profile.webp',
        imageAlt: 'SUE founder profile',

        showImage: true,
        showEyebrow: true,
    },

    story: {
        id: 'about-story',
        enabled: true,
        sortOrder: 20,

        eyebrow: 'OUR STORY',
        title: 'The Beginning of SUE',
        heading: 'The Beginning of SUE',

        description:
            'SUE brings together thoughtfully selected books, ' +
            'educational wellness programs and opportunities ' +
            'for meaningful personal reflection.',

        paragraphs: [
            'We believe reading can introduce new perspectives, ' +
            'encourage curiosity and support lifelong learning.',

            'Through books and wellness education, SUE hopes ' +
            'to create opportunities for individuals to learn, ' +
            'reflect and grow at their own pace.',
        ],
    },

    founder: {
        id: 'about-founder',
        enabled: true,
        sortOrder: 30,

        eyebrow: 'MEET THE FOUNDER',
        title: 'Meet Sue',
        heading: 'Meet Sue',

        name: 'Sue',
        role: 'Founder',

        description:
            'SUE is a space for meaningful reading, personal ' +
            'reflection and everyday wellbeing.',

        image: '/images/about/sue-profile.webp',
        imageAlt: 'Portrait of Sue',

        qualifications: [],
        socialLinks: [],
    },

    mission: {
        id: 'about-mission',
        enabled: true,
        sortOrder: 40,

        title: 'Our Mission',
        heading: 'Our Mission',

        description:
            'To encourage meaningful reading, lifelong learning ' +
            'and personal wellbeing through thoughtfully selected ' +
            'books and educational experiences.',
    },

    vision: {
        id: 'about-vision',
        enabled: true,
        sortOrder: 50,

        title: 'Our Vision',
        heading: 'Our Vision',

        description:
            'To build an inclusive community that values ' +
            'learning, reflection and personal growth.',
    },

    values: {
        id: 'about-values',
        enabled: true,
        sortOrder: 60,

        eyebrow: 'WHAT WE BELIEVE IN',
        title: 'Our Core Values',
        heading: 'Our Core Values',

        items: [
            {
                id: 'growth',
                enabled: true,
                sortOrder: 10,
                icon: 'sprout',

                title: 'Personal Growth',

                description:
                    'Encouraging learning, curiosity and ' +
                    'meaningful personal development.',
            },

            {
                id: 'wellbeing',
                enabled: true,
                sortOrder: 20,
                icon: 'heart',

                title: 'Wellbeing',

                description:
                    'Promoting thoughtful approaches to ' +
                    'everyday wellbeing and self-care.',
            },

            {
                id: 'community',
                enabled: true,
                sortOrder: 30,
                icon: 'users',

                title: 'Community',

                description:
                    'Creating opportunities for connection, ' +
                    'shared learning and belonging.',
            },

            {
                id: 'integrity',
                enabled: true,
                sortOrder: 40,
                icon: 'shield-check',

                title: 'Integrity',

                description:
                    'Valuing honesty, responsibility and ' +
                    'respect in our interactions.',
            },

            {
                id: 'inclusivity',
                enabled: true,
                sortOrder: 50,
                icon: 'handshake',

                title: 'Inclusivity',

                description:
                    'Welcoming different experiences, ' +
                    'perspectives and learning journeys.',
            },

            {
                id: 'learning',
                enabled: true,
                sortOrder: 60,
                icon: 'book-open',

                title: 'Lifelong Learning',

                description:
                    'Recognizing that learning and growth ' +
                    'continue throughout life.',
            },
        ],
    },

    offerings: {
        id: 'about-offerings',
        enabled: true,
        sortOrder: 70,

        title: 'What We Offer',

        items: [
            {
                id: 'books',
                enabled: true,
                sortOrder: 10,
                icon: 'book-open',

                title: 'Thoughtfully Selected Books',

                description:
                    'Explore books that encourage reading, ' +
                    'reflection and personal development.',

                action: {
                    label: 'Explore Books',
                    href: '/books',
                    path: '/books',
                },
            },

            {
                id: 'programs',
                enabled: true,
                sortOrder: 20,
                icon: 'heart',

                title: 'Wellness Programs',

                description:
                    'Discover educational opportunities ' +
                    'for learning and everyday wellbeing.',

                action: {
                    label: 'Explore Programs',
                    href: '/programs',
                    path: '/programs',
                },
            },

            {
                id: 'journal',
                enabled: true,
                sortOrder: 30,
                icon: 'file-text',

                title: 'The SUE Journal',

                description:
                    'Find thoughtful articles, reflections ' +
                    'and reading recommendations.',

                action: {
                    label: 'Read Our Blog',
                    href: '/blog',
                    path: '/blog',
                },
            },
        ],
    },

    callToAction: {
        id: 'about-cta',
        enabled: true,
        sortOrder: 80,

        title: 'Begin Your Journey with SUE',

        description:
            'Explore our books, discover our programs ' +
            'and find opportunities to learn and grow.',

        primaryAction: {
            enabled: true,
            label: 'Explore Books',
            href: '/books',
            path: '/books',
        },

        secondaryAction: {
            enabled: true,
            label: 'Contact Us',
            href: '/contact',
            path: '/contact',
        },
    },
}

/* =========================================================
   CONTACT US
   ========================================================= */

const contactContent = {
    hero: {
        id: 'contact-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'GET IN TOUCH',
        title: 'We Would Love to Hear from You',

        description:
            'Get in touch with SUE for book enquiries, ' +
            'program information, partnerships or general assistance.',
    },

    contactDetails: {
        id: 'contact-details',
        enabled: true,
        sortOrder: 20,

        title: 'Contact Information',

        // Add verified business contact details here.
        items: [],
    },

    businessHours: {
        id: 'contact-business-hours',
        enabled: false,
        sortOrder: 30,

        title: 'Business Hours',

        timezone: 'Africa/Nairobi',

        items: [],
    },

    form: {
        id: 'contact-form',
        enabled: true,
        sortOrder: 40,

        title: 'Send Us a Message',

        description:
            'Select the subject of your enquiry and ' +
            'provide the relevant information.',

        submitLabel: 'Send Message',
        submittingLabel: 'Sending Message...',

        requirePrivacyConsent: true,

        privacyPath: '/privacy-policy',

        categories: [
            {
                id: 'general',
                value: 'general',
                label: 'General Enquiry',
                enabled: true,
                sortOrder: 10,
            },

            {
                id: 'books',
                value: 'books',
                label: 'Books & Products',
                enabled: true,
                sortOrder: 20,
            },

            {
                id: 'orders',
                value: 'orders',
                label: 'Orders & Delivery',
                enabled: true,
                sortOrder: 30,
            },

            {
                id: 'programs',
                value: 'programs',
                label: 'Wellness Programs',
                enabled: true,
                sortOrder: 40,
            },

            {
                id: 'partnerships',
                value: 'partnerships',
                label: 'Partnerships',
                enabled: true,
                sortOrder: 50,
            },

            {
                id: 'feedback',
                value: 'feedback',
                label: 'Feedback',
                enabled: true,
                sortOrder: 60,
            },

            {
                id: 'other',
                value: 'other',
                label: 'Other',
                enabled: true,
                sortOrder: 70,
            },
        ],

        fields: {
            firstName: {
                enabled: true,
                required: true,
                maxLength: 100,
            },

            lastName: {
                enabled: true,
                required: true,
                maxLength: 100,
            },

            email: {
                enabled: true,
                required: true,
                maxLength: 254,
            },

            phone: {
                enabled: true,
                required: false,
                maxLength: 30,
            },

            subject: {
                enabled: true,
                required: true,
                maxLength: 200,
            },

            message: {
                enabled: true,
                required: true,
                maxLength: 3000,
            },
        },

        settings: {
            submissionEnabled: false,
            previewOnly: true,
            showCharacterCount: true,
        },
    },

    quickLinks: {
        id: 'contact-quick-links',
        enabled: true,
        sortOrder: 50,

        title: 'Helpful Resources',

        items: [
            {
                id: 'books',
                enabled: true,
                sortOrder: 10,
                title: 'Browse Books',
                icon: 'book-open',
                href: '/books',
                path: '/books',
            },

            {
                id: 'programs',
                enabled: true,
                sortOrder: 20,
                title: 'Wellness Programs',
                icon: 'heart',
                href: '/programs',
                path: '/programs',
            },

            {
                id: 'delivery',
                enabled: true,
                sortOrder: 30,
                title: 'Delivery & Returns',
                icon: 'truck',
                href: '/delivery-returns',
                path: '/delivery-returns',
            },

            {
                id: 'faq',
                enabled: true,
                sortOrder: 40,
                title: 'Frequently Asked Questions',
                icon: 'circle-help',
                href: '/faq',
                path: '/faq',
            },

            {
                id: 'support',
                enabled: true,
                sortOrder: 50,
                title: 'Support Centre',
                icon: 'headphones',
                href: '/support',
                path: '/support',
            },
        ],
    },

    callToAction: {
        id: 'contact-cta',
        enabled: true,
        sortOrder: 60,

        title: 'Looking for a Quick Answer?',

        description:
            'Explore our Support Centre for helpful ' +
            'information and frequently asked questions.',

        action: {
            label: 'Visit Support Centre',
            href: '/support',
            path: '/support',
        },
    },
}

/* =========================================================
   SUPPORT KNOWLEDGE BASE

   Shared by the FAQ and Support Centre pages.
   ========================================================= */

const supportTopics = [
    {
        id: 'books',
        title: 'Books & Products',
        description:
            'Book information, availability and browsing.',
        icon: 'book',
        enabled: true,
        sortOrder: 10,

        articles: [
            {
                id: 'find-books',
                title: 'How do I find a book?',
                answer:
                    'Visit the bookstore and use the available ' +
                    'search and filtering options to explore books.',
                keywords: [
                    'books',
                    'authors',
                    'search',
                    'categories',
                ],

                action: {
                    label: 'Browse Books',
                    href: '/books',
                },
            },

            {
                id: 'book-availability',
                title: 'How can I check book availability?',
                answer:
                    'Refer to the individual book page for ' +
                    'available product and stock information.',
                keywords: [
                    'stock',
                    'availability',
                    'inventory',
                ],
            },

            {
                id: 'book-details',
                title: 'Where can I find book details?',
                answer:
                    'Open the relevant book page to view its ' +
                    'available description, author and format.',
            },
        ],
    },

    {
        id: 'orders',
        title: 'Orders & Purchases',
        description:
            'Order history, purchases and order enquiries.',
        icon: 'shopping',
        enabled: true,
        sortOrder: 20,

        articles: [
            {
                id: 'order-history',
                title: 'Where can I view my orders?',
                answer:
                    'When order history is available, sign in ' +
                    'and visit the orders section of your account.',

                action: {
                    label: 'My Orders',
                    href: '/account/orders',
                },
            },

            {
                id: 'order-assistance',
                title: 'How can I get help with an order?',
                answer:
                    'Contact customer support with the relevant ' +
                    'order reference and a description of the issue. ' +
                    'Do not share passwords or payment credentials.',

                action: {
                    label: 'Contact Us',
                    href: '/contact',
                },
            },
        ],
    },

    {
        id: 'delivery',
        title: 'Delivery & Collection',
        description:
            'Delivery arrangements and shipment information.',
        icon: 'delivery',
        enabled: true,
        sortOrder: 30,

        articles: [
            {
                id: 'delivery-options',
                title: 'What delivery options are available?',
                answer:
                    'Available delivery options will depend on ' +
                    'the published arrangements and destination.',

                action: {
                    label: 'Delivery Information',
                    href: '/delivery-returns',
                },
            },

            {
                id: 'delivery-charges',
                title: 'How are delivery charges calculated?',
                answer:
                    'Delivery charges will be displayed when ' +
                    'delivery and checkout services are available.',
            },

            {
                id: 'track-order',
                title: 'How can I track my order?',
                answer:
                    'When tracking information is available, ' +
                    'it will appear in the relevant order details.',

                action: {
                    label: 'My Orders',
                    href: '/account/orders',
                },
            },
        ],
    },

    {
        id: 'returns',
        title: 'Returns & Refunds',
        description:
            'Return eligibility and refund enquiries.',
        icon: 'return',
        enabled: true,
        sortOrder: 40,

        articles: [
            {
                id: 'return-policy',
                title: 'Where can I find the returns policy?',
                answer:
                    'Refer to the Delivery & Returns page for ' +
                    'approved and published return arrangements.',

                action: {
                    label: 'Delivery & Returns',
                    href: '/delivery-returns',
                },
            },

            {
                id: 'refund-enquiry',
                title: 'How can I enquire about a refund?',
                answer:
                    'Contact customer support with the relevant ' +
                    'order reference. Eligibility and processing ' +
                    'depend on the applicable published policy.',

                action: {
                    label: 'Contact Support',
                    href: '/contact',
                },
            },
        ],
    },

    {
        id: 'payments',
        title: 'Payments & Billing',
        description:
            'Payment availability and billing assistance.',
        icon: 'payment',
        enabled: true,
        sortOrder: 50,

        articles: [
            {
                id: 'payment-methods',
                title: 'Which payment methods are supported?',
                answer:
                    'Available payment methods will be displayed ' +
                    'during checkout when payment services are enabled.',

                keywords: [
                    'payment',
                    'billing',
                    'checkout',
                ],
            },

            {
                id: 'payment-problems',
                title: 'What should I do if I have a payment problem?',
                answer:
                    'Contact customer support for assistance. ' +
                    'Never share your PIN, password, card security ' +
                    'code or one-time verification code.',

                action: {
                    label: 'Contact Support',
                    href: '/contact',
                },
            },
        ],
    },

    {
        id: 'account',
        title: 'My Account',
        description:
            'Account management and sign-in assistance.',
        icon: 'account',
        enabled: true,
        sortOrder: 60,

        articles: [
            {
                id: 'forgot-password',
                title: 'What if I forget my password?',
                answer:
                    'Use the password recovery page when ' +
                    'account recovery services are available.',

                action: {
                    label: 'Reset Password',
                    href: '/forgot-password',
                },
            },

            {
                id: 'account-information',
                title: 'How can I update my account information?',
                answer:
                    'Sign in and visit your account dashboard ' +
                    'to review available profile settings.',

                action: {
                    label: 'My Account',
                    href: '/account',
                },
            },
        ],
    },

    {
        id: 'wellness',
        title: 'Wellness Programs',
        description:
            'Program information and participation enquiries.',
        icon: 'wellness',
        enabled: true,
        sortOrder: 70,

        articles: [
            {
                id: 'available-programs',
                title: 'Where can I find available wellness programs?',
                answer:
                    'Visit the programs page to explore published ' +
                    'program descriptions and participation information.',

                action: {
                    label: 'Explore Programs',
                    href: '/programs',
                },
            },

            {
                id: 'program-registration',
                title: 'How can I register for a program?',
                answer:
                    'Refer to the relevant program page for ' +
                    'eligibility and available registration arrangements.',
            },

            {
                id: 'program-information',
                title: 'Can I enquire about a program?',
                answer:
                    'Contact SUE for information about program ' +
                    'objectives, participation requirements and ' +
                    'facilitator qualifications. Educational wellness ' +
                    'programs do not replace professional healthcare.',

                action: {
                    label: 'Contact Us',
                    href: '/contact',
                },
            },
        ],
    },

    {
        id: 'privacy',
        title: 'Privacy & Policies',
        description:
            'Website policies and personal information enquiries.',
        icon: 'privacy',
        enabled: true,
        sortOrder: 80,

        articles: [
            {
                id: 'privacy-policy',
                title: 'Where can I read the privacy policy?',
                answer:
                    'Visit the Privacy Policy page to check ' +
                    'whether an approved policy is available.',

                action: {
                    label: 'Privacy Policy',
                    href: '/privacy-policy',
                },
            },

            {
                id: 'website-terms',
                title: 'Where can I find the website terms?',
                answer:
                    'Visit the Terms & Conditions page to check ' +
                    'whether approved website terms are available.',

                action: {
                    label: 'Terms & Conditions',
                    href: '/terms',
                },
            },
        ],
    },
]

/* =========================================================
   NORMALIZED KNOWLEDGE BASE
   ========================================================= */

export const supportKnowledgeBase = supportTopics.map(
    (category) => ({
        ...category,

        articles: category.articles.map(
            (article, index) => ({
                enabled: true,
                visible: true,
                sortOrder: (index + 1) * 10,
                keywords: [],
                ...article,
            })
        ),
    })
)

/* =========================================================
   FAQ CONTENT
   ========================================================= */

const faqContent = {
    hero: {
        id: 'faq-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'WE ARE HERE TO HELP',

        title: 'Frequently Asked Questions',

        description:
            'Find helpful answers about books, orders, ' +
            'delivery, accounts and wellness programs.',

        searchPlaceholder: 'Search frequently asked questions...',
    },

    categories: supportKnowledgeBase.map(
        (category) => ({
            id: category.id,
            name: category.title,
            title: category.title,
            icon: category.icon,
            enabled: category.enabled,
            sortOrder: category.sortOrder,
        })
    ),

    questions: supportKnowledgeBase.flatMap(
        (category) =>
            category.articles.map(
                (article) => ({
                    id: article.id,
                    categoryId: category.id,

                    question: article.title,
                    answer: article.answer,

                    keywords: article.keywords,
                    action: article.action ?? null,

                    enabled: article.enabled,
                    visible: article.visible,
                    sortOrder: article.sortOrder,
                })
            )
    ),

    support: {
        id: 'faq-support',
        enabled: true,
        sortOrder: 30,

        title: 'Still Have a Question?',

        description:
            'Explore our Support Centre or contact SUE ' +
            'for additional assistance.',

        primaryAction: {
            label: 'Contact Us',
            href: '/contact',
            path: '/contact',
        },

        secondaryAction: {
            label: 'Support Centre',
            href: '/support',
            path: '/support',
        },
    },

    settings: {
        showSearch: true,
        showCategories: true,
        showQuestionCount: true,
        showSupport: true,

        allowMultipleExpandedQuestions: false,
        allowExpandAll: true,
    },
}

/* =========================================================
   DELIVERY & RETURNS
   ========================================================= */

const deliveryReturnsContent = {
    hero: {
        id: 'delivery-returns-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'CUSTOMER INFORMATION',

        title: 'Delivery & Returns',

        description:
            'Find information about delivery arrangements, ' +
            'collection, returns and refund enquiries.',
    },

    notice: {
        id: 'delivery-policy-notice',
        enabled: true,
        sortOrder: 20,

        title: 'Delivery and Returns Information',

        description:
            'Delivery charges, coverage, return eligibility ' +
            'and refund arrangements have not yet been confirmed ' +
            'in this development configuration.',
    },

    delivery: {
        id: 'delivery-methods',
        enabled: true,
        sortOrder: 30,

        title: 'Delivery Options',

        description:
            'Available delivery and collection options ' +
            'will be provided once configured.',

        methods: [],
    },

    coverage: {
        id: 'delivery-coverage',
        enabled: true,
        sortOrder: 40,

        title: 'Delivery Coverage',

        description:
            'Confirmed delivery destinations will ' +
            'be listed when available.',

        areas: [],
    },

    charges: {
        id: 'delivery-charges',
        enabled: true,
        sortOrder: 50,

        title: 'Delivery Charges',

        currency: 'KES',

        description:
            'Delivery charges have not yet been configured.',

        items: [],
    },

    tracking: {
        id: 'delivery-tracking',
        enabled: true,
        sortOrder: 60,

        title: 'Order Tracking',

        description:
            'Tracking information will be available through ' +
            'the relevant order details when supported.',

        steps: [
            {
                id: 'sign-in',
                enabled: true,
                sortOrder: 10,

                title: 'Sign In',

                description:
                    'Access your customer account when available.',
            },

            {
                id: 'open-orders',
                enabled: true,
                sortOrder: 20,

                title: 'Open Your Orders',

                description:
                    'Select the relevant order from your order history.',
            },

            {
                id: 'view-tracking',
                enabled: true,
                sortOrder: 30,

                title: 'View Tracking Information',

                description:
                    'Review available shipment and tracking details.',
            },
        ],

        action: {
            label: 'My Orders',
            href: '/account/orders',
            path: '/account/orders',
        },
    },

    returns: {
        id: 'returns-policy',
        enabled: true,
        sortOrder: 70,

        title: 'Returns Policy',

        description:
            'Approved return eligibility requirements ' +
            'will be published once confirmed.',

        returnWindowDays: null,

        conditions: [],
        exclusions: [],
    },

    returnProcess: {
        id: 'return-process',
        enabled: true,
        sortOrder: 80,

        title: 'Return Enquiries',

        description:
            'Contact customer support to enquire about ' +
            'the applicable return arrangements.',

        steps: [
            {
                id: 'contact-support',
                enabled: true,
                sortOrder: 10,

                title: 'Contact Customer Support',

                description:
                    'Provide the relevant order reference ' +
                    'and explain the reason for your enquiry.',
            },

            {
                id: 'review-enquiry',
                enabled: true,
                sortOrder: 20,

                title: 'Review Applicable Information',

                description:
                    'Return eligibility depends on the ' +
                    'approved policy and applicable requirements.',
            },
        ],

        action: {
            label: 'Contact Support',
            href: '/contact',
            path: '/contact',
        },
    },

    refunds: {
        id: 'refunds-policy',
        enabled: true,
        sortOrder: 90,

        title: 'Refund Information',

        description:
            'Refund methods, eligibility and processing ' +
            'periods have not yet been configured.',

        processingDays: null,

        methods: [],
        conditions: [],
    },

    faq: {
        id: 'delivery-faq',
        enabled: true,
        sortOrder: 100,

        title: 'Common Questions',

        items: supportKnowledgeBase
            .filter(
                (category) =>
                    category.id === 'delivery' ||
                    category.id === 'returns'
            )
            .flatMap(
                (category) =>
                    category.articles.map(
                        (article) => ({
                            ...article,
                            question: article.title,
                        })
                    )
            ),
    },

    support: {
        id: 'delivery-support',
        enabled: true,
        sortOrder: 110,

        title: 'Need Assistance?',

        description:
            'Contact SUE for additional delivery ' +
            'and returns information.',

        primaryAction: {
            label: 'Contact Us',
            href: '/contact',
            path: '/contact',
        },

        secondaryAction: {
            label: 'Support Centre',
            href: '/support',
            path: '/support',
        },
    },

    settings: {
        showSectionNavigation: true,
        showPreviewNotice: true,
    },
}

/* =========================================================
   PRIVACY POLICY

   Intentionally unavailable until an approved policy exists.
   Do not invent data processing practices or legal claims.
   ========================================================= */

const privacyPolicyContent = {
    id: 'privacy-policy',

    slug: 'privacy-policy',

    status: 'draft',

    published: false,

    version: null,

    effectiveDate: null,

    updatedAt: null,

    publishedAt: null,

    hero: {
        id: 'privacy-policy-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'LEGAL INFORMATION',

        title: 'Privacy Policy',

        description:
            'Information about personal data handling ' +
            'and privacy arrangements.',
    },

    notice: {
        id: 'privacy-policy-notice',
        enabled: true,
        sortOrder: 20,

        title: 'Privacy Policy Pending',

        description:
            'An approved privacy policy has not yet ' +
            'been published.',
    },

    introduction: {
        id: 'privacy-policy-introduction',
        enabled: false,

        title: 'Introduction',

        paragraphs: [],
    },

    sections: [],

    contact: {
        id: 'privacy-contact',
        enabled: true,

        title: 'Privacy Enquiries',

        description:
            'Contact SUE for information about ' +
            'privacy-related enquiries.',

        action: {
            label: 'Contact Us',
            href: '/contact',
            path: '/contact',
        },
    },

    settings: {
        showTableOfContents: true,
        showVersion: true,
        showEffectiveDate: true,
        showLastUpdated: true,
        showPreviewNotice: true,

        allowDataRequestSubmission: false,
    },
}

/* =========================================================
   TERMS & CONDITIONS

   Intentionally unavailable until approved terms exist.
   ========================================================= */

const termsContent = {
    id: 'terms',

    slug: 'terms',

    status: 'draft',

    published: false,

    version: null,

    effectiveDate: null,

    updatedAt: null,

    publishedAt: null,

    hero: {
        id: 'terms-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'LEGAL INFORMATION',

        title: 'Terms & Conditions',

        description:
            'Information about the applicable terms ' +
            'for using SUE and its services.',
    },

    notice: {
        id: 'terms-notice',
        enabled: true,
        sortOrder: 20,

        title: 'Terms & Conditions Pending',

        description:
            'Approved website terms have not yet ' +
            'been published.',
    },

    introduction: {
        id: 'terms-introduction',
        enabled: false,

        title: 'Introduction',

        paragraphs: [],
    },

    sections: [],

    contact: {
        id: 'terms-contact',
        enabled: true,

        title: 'Questions About Our Terms?',

        description:
            'Contact SUE for additional information.',

        action: {
            label: 'Contact Us',
            href: '/contact',
            path: '/contact',
        },
    },

    settings: {
        showTableOfContents: true,
        showVersion: true,
        showEffectiveDate: true,
        showLastUpdated: true,
        showPreviewNotice: true,
    },
}

/* =========================================================
   SUPPORT CENTRE
   ========================================================= */

const supportContent = {
    hero: {
        id: 'support-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'SUE CUSTOMER SUPPORT',

        title: 'How Can We Help You?',

        description:
            'Find helpful information about our bookstore, ' +
            'wellness programs, customer accounts and services.',

        searchPlaceholder:
            'Search for answers, topics or questions...',

        searchButtonLabel: 'Search',
    },

    categories: supportKnowledgeBase,

    quickLinks: [
        {
            id: 'my-orders',
            enabled: true,
            sortOrder: 10,

            title: 'My Orders',
            description: 'Access your order history.',
            icon: 'package',
            href: '/account/orders',
        },

        {
            id: 'my-account',
            enabled: true,
            sortOrder: 20,

            title: 'My Account',
            description: 'Manage your account information.',
            icon: 'account',
            href: '/account',
        },

        {
            id: 'faq',
            enabled: true,
            sortOrder: 30,

            title: 'Frequently Asked Questions',
            description: 'Explore answers to common questions.',
            icon: 'help',
            href: '/faq',
        },

        {
            id: 'delivery-returns',
            enabled: true,
            sortOrder: 40,

            title: 'Delivery & Returns',
            description: 'Review delivery and returns information.',
            icon: 'delivery',
            href: '/delivery-returns',
        },
    ],

    contact: {
        id: 'support-contact',
        enabled: true,
        sortOrder: 40,

        eyebrow: 'GET IN TOUCH',

        title: 'Still Need Assistance?',

        description:
            'If you cannot find the information you need, ' +
            'contact SUE through the available support channels.',

        channels: [
            {
                id: 'contact-form',
                enabled: true,
                sortOrder: 10,

                title: 'Contact Us',

                description:
                    'Visit our contact page for general enquiries.',

                icon: 'mail',

                action: {
                    label: 'Contact Us',
                    href: '/contact',
                },
            },

            {
                id: 'general-help',
                enabled: true,
                sortOrder: 20,

                title: 'General Assistance',

                description:
                    'Find additional answers and helpful information.',

                icon: 'help',

                action: {
                    label: 'View FAQs',
                    href: '/faq',
                },
            },
        ],
    },

    settings: {
        showBreadcrumb: true,

        showQuickLinks: true,

        showCategories: true,

        showArticles: true,

        showFeaturedArticles: true,

        showPopularArticles: true,

        showContact: true,

        showSearch: true,

        showArticleCount: true,

        allowMultipleExpandedArticles: false,

        liveChatEnabled: false,

        ticketSubmissionEnabled: false,

        attachmentsEnabled: false,

        sectionOrder: [
            'hero',
            'quickLinks',
            'categories',
            'featuredArticles',
            'popularArticles',
            'articles',
            'contact',
        ],
    },
}

/* =========================================================
   NOT FOUND PAGE
   ========================================================= */

const notFoundContent = {
    hero: {
        id: 'not-found-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'PAGE NOT FOUND',

        errorCode: '404',

        title: 'This Page Could Not Be Found',

        description:
            'The page you are looking for may have been ' +
            'moved, removed or is currently unavailable.',

        primaryAction: {
            enabled: true,
            label: 'Back to Home',
            href: '/',
            path: '/',
        },

        secondaryAction: {
            enabled: true,
            label: 'Explore Books',
            href: '/books',
            path: '/books',
        },
    },

    search: {
        id: 'not-found-search',

        enabled: true,

        sortOrder: 15,

        title: 'Looking for Something Specific?',

        description:
            'Search our bookstore to discover your next read.',

        placeholder:
            'Search by book title or author...',

        buttonLabel: 'Search',

        accessibleLabel: 'Search the bookstore',

        validationMessage:
            'Enter a book title, author or keyword.',

        path: '/books',

        queryParameter: 'search',

        maxLength: 120,
    },

    quickLinks: {
        id: 'not-found-links',
        enabled: true,
        sortOrder: 20,

        title: 'Explore SUE',

        items: [
            {
                id: 'home',
                enabled: true,
                sortOrder: 10,

                title: 'Home',
                description: 'Return to the homepage.',
                icon: 'home',
                href: '/',
                path: '/',
            },

            {
                id: 'books',
                enabled: true,
                sortOrder: 20,

                title: 'Books',
                description: 'Discover our book collection.',
                icon: 'book-open',
                href: '/books',
                path: '/books',
            },

            {
                id: 'programs',
                enabled: true,
                sortOrder: 30,

                title: 'Wellness Programs',
                description: 'Explore available programs.',
                icon: 'heart',
                href: '/programs',
                path: '/programs',
            },

            {
                id: 'blog',
                enabled: true,
                sortOrder: 40,

                title: 'Our Blog',
                description: 'Read articles and reflections.',
                icon: 'file-text',
                href: '/blog',
                path: '/blog',
            },

            {
                id: 'support',
                enabled: true,
                sortOrder: 50,

                title: 'Support Centre',
                description: 'Find helpful information.',
                icon: 'headphones',
                href: '/support',
                path: '/support',
            },
        ],
    },

    support: {
        id: 'not-found-support',
        enabled: true,
        sortOrder: 30,

        title: 'Need Help Finding Something?',

        description:
            'Visit the Support Centre or contact SUE ' +
            'for assistance.',

        action: {
            label: 'Support Centre',
            href: '/support',
            path: '/support',
        },
    },

    settings: {
        showErrorCode: true,

        showIllustration: true,

        showQuickLinks: true,

        showNavigation: true,

        showSupport: true,

        showBackButton: true,

        showSearch: true,
    },
}

/* =========================================================
   BOOK CATALOGUE PAGE
   ========================================================= */

const booksContent = {
    hero: {
        id: 'books-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'THE SUE BOOKSHELF',

        title: 'Discover Your Next Read',

        heading: 'Discover Your Next Read',

        description:
            'Explore thoughtfully selected books for ' +
            'learning, reflection and personal growth.',
    },

    catalogue: {
        id: 'books-catalogue',
        enabled: true,
        sortOrder: 20,

        title: 'Explore Our Books',

        pageSize: 12,

        defaultSort: 'featured',

        showSearch: true,
        showFilters: true,
        showSorting: true,
        showPagination: true,
        showPrices: true,
        showAvailability: true,
        showWishlist: false,
    },

    emptyState: {
        title: 'No Books Found',

        description:
            'Try changing your search or filtering options.',

        actionLabel: 'Clear Filters',
    },
}

/* =========================================================
   WELLNESS PROGRAMS PAGE
   ========================================================= */

const programsContent = {
    hero: {
        id: 'programs-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'NURTURE YOUR WELLBEING',

        title: 'Wellness Programs',

        heading: 'Wellness Programs',

        description:
            'Explore educational experiences that encourage ' +
            'reflection, learning and everyday wellbeing.',
    },

    catalogue: {
        id: 'programs-catalogue',
        enabled: true,
        sortOrder: 20,

        title: 'Explore Our Programs',

        pageSize: 9,

        defaultSort: 'featured',

        showSearch: true,
        showFilters: true,
        showSorting: true,
        showPagination: true,
        showAvailability: true,
        showRegistration: false,
    },

    emptyState: {
        title: 'No Programs Found',

        description:
            'Check back for new educational programs ' +
            'and learning opportunities.',
    },

    callToAction: {
        id: 'programs-cta',
        enabled: true,
        sortOrder: 30,

        title: 'Have a Question About Our Programs?',

        description:
            'Contact SUE for program information ' +
            'and participation requirements.',

        action: {
            label: 'Contact Us',
            href: '/contact',
            path: '/contact',
        },
    },
}

/* =========================================================
   BLOG PAGE
   ========================================================= */

const blogContent = {
    hero: {
        id: 'blog-hero',
        enabled: true,
        sortOrder: 10,

        eyebrow: 'THE SUE JOURNAL',

        title: 'Read, Reflect & Grow',

        heading: 'Read, Reflect & Grow',

        description:
            'Discover thoughtful articles, reading ' +
            'recommendations and reflections on wellbeing.',
    },

    catalogue: {
        id: 'blog-catalogue',
        enabled: true,
        sortOrder: 20,

        title: 'Latest Articles',

        pageSize: 9,

        defaultSort: 'latest',

        showSearch: true,
        showCategories: true,
        showPagination: true,
        showAuthor: false,
        showDate: true,
        showReadingTime: true,
        showExcerpt: true,
    },

    emptyState: {
        title: 'No Articles Found',

        description:
            'Try another search or check back ' +
            'for new articles.',
    },
}

/* =========================================================
   PAGE SEO CONFIGURATION
   ========================================================= */

export const informationalSeo = {
    about: {
        title: 'About Us | SUE',

        description:
            'Discover the purpose, vision and values behind ' +
            'SUE — Books, Wellness & Growth.',
    },

    contact: {
        title: 'Contact Us | SUE',

        description:
            'Contact SUE for book enquiries, wellness ' +
            'program information and customer assistance.',
    },

    faq: {
        title: 'Frequently Asked Questions | SUE',

        description:
            'Find answers to common questions about ' +
            'books, accounts, orders and wellness programs.',
    },

    'delivery-returns': {
        title: 'Delivery & Returns | SUE',

        description:
            'Find information about delivery arrangements, ' +
            'returns and refund enquiries at SUE.',
    },

    'privacy-policy': {
        title: 'Privacy Policy | SUE',

        description:
            'Privacy information and personal data enquiries.',

        robots: {
            index: false,
            follow: false,
        },
    },

    terms: {
        title: 'Terms & Conditions | SUE',

        description:
            'Website terms and conditions information.',

        robots: {
            index: false,
            follow: false,
        },
    },

    support: {
        title: 'Support Centre | SUE',

        description:
            'Find customer assistance, helpful resources ' +
            'and answers to common questions.',
    },

    'not-found': {
        title: 'Page Not Found | SUE',

        description:
            'The requested page could not be found.',

        robots: {
            index: false,
            follow: false,
        },
    },

    books: {
        title: 'Shop Books | SUE',

        description:
            'Explore thoughtfully selected books for ' +
            'reading, reflection and personal growth.',
    },

    programs: {
        title: 'Wellness Programs | SUE',

        description:
            'Explore educational wellness programs ' +
            'and meaningful learning experiences.',
    },

    blog: {
        title: 'The SUE Journal | SUE',

        description:
            'Discover articles about books, reading, ' +
            'wellbeing and personal growth.',
    },
}

/* =========================================================
   PAGE CONTENT REGISTRY
   ========================================================= */

const pageDefinitions = {
    about: aboutContent,

    contact: contactContent,

    faq: faqContent,

    'delivery-returns': deliveryReturnsContent,

    'privacy-policy': privacyPolicyContent,

    terms: termsContent,

    support: supportContent,

    'not-found': notFoundContent,

    books: booksContent,

    programs: programsContent,

    blog: blogContent,
}

export const informationalContent = Object.fromEntries(
    Object.entries(pageDefinitions).map(
        ([slug, content]) => [
            slug,
            {
                slug,

                enabled: true,

                isMock: true,

                isPreview: true,

                ...content,

                seo: informationalSeo[slug] ?? null,
            },
        ]
    )
)

/* =========================================================
   PAGE SECTION ORDER
   ========================================================= */

export const informationalSectionOrder = {
    about: [
        'hero',
        'story',
        'founder',
        'mission',
        'vision',
        'values',
        'offerings',
        'callToAction',
    ],

    contact: [
        'hero',
        'contactDetails',
        'businessHours',
        'form',
        'quickLinks',
        'callToAction',
    ],

    faq: [
        'hero',
        'categories',
        'questions',
        'support',
    ],

    'delivery-returns': [
        'hero',
        'notice',
        'delivery',
        'coverage',
        'charges',
        'tracking',
        'returns',
        'returnProcess',
        'refunds',
        'faq',
        'support',
    ],

    'privacy-policy': [
        'hero',
        'notice',
        'introduction',
        'sections',
        'contact',
    ],

    terms: [
        'hero',
        'notice',
        'introduction',
        'sections',
        'contact',
    ],

    support: [
        'hero',
        'quickLinks',
        'categories',
        'contact',
    ],

    'not-found': [
        'hero',
        'search',
        'quickLinks',
        'support',
    ],

    books: [
        'hero',
        'catalogue',
        'emptyState',
    ],

    programs: [
        'hero',
        'catalogue',
        'emptyState',
        'callToAction',
    ],

    blog: [
        'hero',
        'catalogue',
        'emptyState',
    ],
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default informationalContent