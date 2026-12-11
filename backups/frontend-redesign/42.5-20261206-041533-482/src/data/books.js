
/* =========================================================
   SUE — Books, Wellness & Growth
   Temporary Book Catalogue
   File: src/data/books.js

   Development data only.
   This catalogue will eventually be replaced by the API.
   ========================================================= */

export const books = [
    {
        id: 1,
        slug: 'the-mountain-is-you',
        title: 'The Mountain Is You',
        author: 'Brianna Wiest',
        category: 'Personal Growth',
        price: 1850,
        originalPrice: null,
        currency: 'KES',

        coverImage:
            '/images/books/the-mountain-is-you.webp',

        description:
            'An exploration of self-awareness, personal growth ' +
            'and overcoming patterns that hold us back.',

        format: 'Paperback',
        language: 'English',
        stockQuantity: 15,
        inStock: true,
        isFeatured: true,
        isBestseller: true,
        isNew: false,
        status: 'active',
    },

    {
        id: 2,
        slug: 'atomic-habits',
        title: 'Atomic Habits',
        author: 'James Clear',
        category: 'Personal Development',
        price: 2100,
        originalPrice: null,
        currency: 'KES',

        coverImage:
            '/images/books/atomic-habits.webp',

        description:
            'A practical approach to building positive habits ' +
            'and creating lasting change through small steps.',

        format: 'Paperback',
        language: 'English',
        stockQuantity: 20,
        inStock: true,
        isFeatured: true,
        isBestseller: true,
        isNew: false,
        status: 'active',
    },

    {
        id: 3,
        slug: 'the-power-of-now',
        title: 'The Power of Now',
        author: 'Eckhart Tolle',
        category: 'Mindfulness',
        price: 1650,
        originalPrice: null,
        currency: 'KES',

        coverImage:
            '/images/books/the-power-of-now.webp',

        description:
            'An introduction to present-moment awareness ' +
            'and mindful living.',

        format: 'Paperback',
        language: 'English',
        stockQuantity: 12,
        inStock: true,
        isFeatured: true,
        isBestseller: false,
        isNew: false,
        status: 'active',
    },

    {
        id: 4,
        slug: 'the-pivot-year',
        title: 'The Pivot Year',
        author: 'Brianna Wiest',
        category: 'Personal Growth',
        price: 1950,
        originalPrice: null,
        currency: 'KES',

        coverImage:
            '/images/books/the-pivot-year.webp',

        description:
            'Daily reflections encouraging self-discovery, ' +
            'intentional living and personal transformation.',

        format: 'Paperback',
        language: 'English',
        stockQuantity: 10,
        inStock: true,
        isFeatured: true,
        isBestseller: false,
        isNew: true,
        status: 'active',
    },

    {
        id: 5,
        slug: 'the-gifts-of-imperfection',
        title: 'The Gifts of Imperfection',
        author: 'Brené Brown',
        category: 'Emotional Wellbeing',
        price: 1800,
        originalPrice: null,
        currency: 'KES',

        coverImage:
            '/images/books/the-gifts-of-imperfection.webp',

        description:
            'An exploration of courage, compassion, ' +
            'connection and authentic living.',

        format: 'Paperback',
        language: 'English',
        stockQuantity: 8,
        inStock: true,
        isFeatured: true,
        isBestseller: false,
        isNew: false,
        status: 'active',
    },

    {
        id: 6,
        slug: 'the-comfort-book',
        title: 'The Comfort Book',
        author: 'Matt Haig',
        category: 'Mental Wellness',
        price: 1750,
        originalPrice: null,
        currency: 'KES',

        coverImage:
            '/images/books/the-comfort-book.webp',

        description:
            'A collection of reflections on hope, ' +
            'perspective and finding comfort in everyday life.',

        format: 'Paperback',
        language: 'English',
        stockQuantity: 14,
        inStock: true,
        isFeatured: true,
        isBestseller: false,
        isNew: true,
        status: 'active',
    },
]

/* =========================================================
   BOOK CATEGORIES
   ========================================================= */

export const bookCategories = [
    {
        id: 1,
        name: 'Personal Growth',
        slug: 'personal-growth',
    },
    {
        id: 2,
        name: 'Personal Development',
        slug: 'personal-development',
    },
    {
        id: 3,
        name: 'Mindfulness',
        slug: 'mindfulness',
    },
    {
        id: 4,
        name: 'Emotional Wellbeing',
        slug: 'emotional-wellbeing',
    },
    {
        id: 5,
        name: 'Mental Wellness',
        slug: 'mental-wellness',
    },
]

/* =========================================================
   CATALOGUE HELPERS
   ========================================================= */

export function getAllBooks() {
    return books.filter(
        (book) => book.status === 'active'
    )
}

export function getFeaturedBooks(limit = 8) {
    return getAllBooks()
        .filter((book) => book.isFeatured)
        .slice(0, limit)
}

export function getBestsellingBooks(limit = 8) {
    return getAllBooks()
        .filter((book) => book.isBestseller)
        .slice(0, limit)
}

export function getNewBooks(limit = 8) {
    return getAllBooks()
        .filter((book) => book.isNew)
        .slice(0, limit)
}

export function getBookBySlug(slug) {
    return getAllBooks().find(
        (book) => book.slug === slug
    ) || null
}

export function getBookById(id) {
    return getAllBooks().find(
        (book) => String(book.id) === String(id)
    ) || null
}

export function getBooksByCategory(category) {
    const normalizedCategory = String(category || '')
        .trim()
        .toLowerCase()

    return getAllBooks().filter((book) => {
        const categoryName = book.category.toLowerCase()

        const categorySlug = categoryName.replace(
            /\s+/g,
            '-'
        )

        return (
            categoryName === normalizedCategory ||
            categorySlug === normalizedCategory
        )
    })
}

export function searchBooks(query = '') {
    const normalizedQuery = String(query)
        .trim()
        .toLowerCase()

    if (!normalizedQuery) {
        return getAllBooks()
    }

    return getAllBooks().filter((book) => {
        const searchableContent = [
            book.title,
            book.author,
            book.category,
            book.description,
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()

        return searchableContent.includes(
            normalizedQuery
        )
    })
}

export function getRelatedBooks(book, limit = 4) {
    if (!book) {
        return []
    }

    const availableBooks = getAllBooks().filter(
        (item) => item.id !== book.id
    )

    const relatedBooks = availableBooks.filter(
        (item) => (
            item.category === book.category ||
            item.author === book.author
        )
    )

    const remainingBooks = availableBooks.filter(
        (item) => !relatedBooks.some(
            (related) => related.id === item.id
        )
    )

    return [
        ...relatedBooks,
        ...remainingBooks,
    ].slice(0, limit)
}

export default books
