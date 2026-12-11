import booksImage from '../../assets/images/editorial/books-collection.jpg'
import wellnessImage from '../../assets/images/editorial/wellness-interior.jpg'
import journalImage from '../../assets/images/editorial/journal-editorial.jpg'
import aboutImage from '../../assets/images/editorial/about-story.jpg'
import contactImage from '../../assets/images/editorial/contact-interior.jpg'
import readingImage from '../../assets/images/editorial/home-reading.jpg'

export const BANNER_FALLBACK_IMAGE = readingImage

export const PAGE_BANNERS = {
    books: {
        title: 'Explore our books',
        breadcrumb: 'Books',
        eyebrow: 'The SUE collection',
        description: 'Discover meaningful stories for every chapter of life.',
        image: booksImage,
        variant: 'editorial',
    },

    programs: {
        title: 'Wellness programmes',
        breadcrumb: 'Wellness',
        eyebrow: 'Make space for yourself',
        description: 'Explore opportunities for reflection, wellbeing and personal growth.',
        image: wellnessImage,
        variant: 'editorial',
    },

    journal: {
        title: 'The SUE journal',
        breadcrumb: 'Journal',
        eyebrow: 'Stories and reflections',
        description: 'Thoughtful perspectives and inspiration for everyday life.',
        image: journalImage,
        variant: 'editorial',
    },

    about: {
        title: 'Our story',
        breadcrumb: 'About us',
        eyebrow: 'Discover SUE',
        description: 'A space to read, reflect, connect and grow.',
        image: aboutImage,
        variant: 'editorial',
    },

    contact: {
        title: 'Get in touch',
        breadcrumb: 'Contact',
        description: 'We welcome your questions, ideas and feedback.',
        image: contactImage,
        variant: 'standard',
    },

    support: {
        title: 'How can we help?',
        breadcrumb: 'Support',
        description: 'Find assistance and answers to your questions.',
        image: contactImage,
        variant: 'standard',
    },

    faq: {
        title: 'Frequently asked questions',
        breadcrumb: 'FAQs',
        description: 'Helpful answers, all in one place.',
        variant: 'compact',
    },

    delivery: {
        title: 'Delivery and returns',
        breadcrumb: 'Delivery and returns',
        description: 'Everything you need to know about receiving and returning your orders.',
        variant: 'compact',
    },

    privacy: {
        title: 'Privacy policy',
        breadcrumb: 'Privacy policy',
        variant: 'compact',
    },

    terms: {
        title: 'Terms and conditions',
        breadcrumb: 'Terms and conditions',
        variant: 'compact',
    },

    cart: {
        title: 'Your shopping cart',
        breadcrumb: 'Shopping cart',
        variant: 'compact',
    },

    account: {
        title: 'My account',
        breadcrumb: 'My account',
        variant: 'compact',
    },

    orders: {
        title: 'My orders',
        breadcrumb: 'My orders',
        parent: {
            label: 'My account',
            to: '/account',
        },
        variant: 'compact',
    },

    'my-programs': {
        title: 'My programmes',
        breadcrumb: 'My programmes',
        parent: {
            label: 'My account',
            to: '/account',
        },
        variant: 'compact',
    },
}

const ROUTES = {
    '/books': 'books',
    '/programs': 'programs',
    '/programmes': 'programs',
    '/wellness': 'programs',
    '/blog': 'journal',
    '/journal': 'journal',
    '/about': 'about',
    '/about-us': 'about',
    '/contact': 'contact',
    '/contact-us': 'contact',
    '/support': 'support',
    '/faq': 'faq',
    '/faqs': 'faq',
    '/frequently-asked-questions': 'faq',
    '/delivery': 'delivery',
    '/delivery-returns': 'delivery',
    '/delivery-and-returns': 'delivery',
    '/privacy': 'privacy',
    '/privacy-policy': 'privacy',
    '/terms': 'terms',
    '/terms-and-conditions': 'terms',
    '/terms-of-service': 'terms',
    '/cart': 'cart',
    '/account': 'account',
    '/account/orders': 'orders',
    '/account/programs': 'my-programs',
    '/account/programmes': 'my-programs',
    '/account/my-programs': 'my-programs',
}

export function resolvePageBanner(pathname) {
    const normalized =
        pathname.replace(/\/+$/, '').toLowerCase() || '/'

    const key = ROUTES[normalized]

    if (!key) return null

    return {
        key,
        ...PAGE_BANNERS[key],
    }
}