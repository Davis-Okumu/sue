-- SUE Books, Wellness & Growth
-- Initial database seed data

SET NAMES utf8mb4;
SET time_zone = '+00:00';

START TRANSACTION;

-- ==========================================
-- 001_books.sql
-- ==========================================
INSERT INTO book_categories
    (name, slug, description, sort_order)
VALUES
    (
        'Mental Health',
        'mental-health',
        'Books about mental health and emotional wellbeing.',
        1
    ),
    (
        'Personal Development',
        'personal-development',
        'Books about personal growth and development.',
        2
    ),
    (
        'Wellness',
        'wellness',
        'Books about healthy living and wellbeing.',
        3
    ),
    (
        'Relationships',
        'relationships',
        'Books about relationships and communication.',
        4
    ),
    (
        'Mindfulness',
        'mindfulness',
        'Books about mindfulness and self-awareness.',
        5
    ),
    (
        'General Reading',
        'general-reading',
        'Books covering a variety of topics.',
        6
    )
ON DUPLICATE KEY UPDATE
    slug = book_categories.slug;

-- ==========================================
-- 002_programs.sql
-- ==========================================
-- Wellness programs will be created through
-- the administration dashboard.
-- No fictional programs are seeded.

-- ==========================================
-- 003_blog.sql
-- ==========================================
INSERT INTO blog_categories
    (name, slug, description)
VALUES
    (
        'Mental Health',
        'mental-health',
        'Articles about mental health and wellbeing.'
    ),
    (
        'Personal Growth',
        'personal-growth',
        'Articles about learning and personal development.'
    ),
    (
        'Wellness',
        'wellness',
        'Articles about everyday wellbeing.'
    ),
    (
        'Books and Reading',
        'books-and-reading',
        'Articles about books and reading.'
    ),
    (
        'Relationships',
        'relationships',
        'Articles about healthy relationships.'
    ),
    (
        'News and Updates',
        'news-and-updates',
        'Updates from SUE.'
    )
ON DUPLICATE KEY UPDATE
    slug = blog_categories.slug;

-- ==========================================
-- 004_content.sql
-- ==========================================
INSERT INTO website_pages
    (page_key, title, content, status)
VALUES
    ('home', 'Home', JSON_OBJECT(), 'draft'),
    ('about', 'About Us', JSON_OBJECT(), 'draft'),
    ('books', 'Books', JSON_OBJECT(), 'draft'),
    ('programs', 'Wellness Programs', JSON_OBJECT(), 'draft'),
    ('blog', 'Blog', JSON_OBJECT(), 'draft'),
    ('contact', 'Contact Us', JSON_OBJECT(), 'draft'),
    ('faq', 'Frequently Asked Questions', JSON_OBJECT(), 'draft'),
    ('delivery-returns', 'Delivery and Returns', JSON_OBJECT(), 'draft'),
    ('privacy-policy', 'Privacy Policy', JSON_OBJECT(), 'draft'),
    ('terms', 'Terms and Conditions', JSON_OBJECT(), 'draft'),
    ('support', 'Support Centre', JSON_OBJECT(), 'draft'),
    ('navigation', 'Website Navigation', JSON_OBJECT(), 'draft'),
    ('footer', 'Website Footer', JSON_OBJECT(), 'draft')
ON DUPLICATE KEY UPDATE
    page_key = website_pages.page_key;

-- ==========================================
-- 005_support.sql
-- ==========================================
INSERT INTO faqs
    (category, question, answer, sort_order, is_published)

SELECT
    'Books',
    'How can I browse available books?',
    'Visit the Books page to explore available titles and categories.',
    1,
    FALSE

WHERE NOT EXISTS (
    SELECT 1 FROM faqs
    WHERE question = 'How can I browse available books?'
);


INSERT INTO faqs
    (category, question, answer, sort_order, is_published)

SELECT
    'Programs',
    'Where can I find wellness programs?',
    'Visit the Programs page to explore available wellness programs.',
    2,
    FALSE

WHERE NOT EXISTS (
    SELECT 1 FROM faqs
    WHERE question = 'Where can I find wellness programs?'
);


INSERT INTO faqs
    (category, question, answer, sort_order, is_published)

SELECT
    'Account',
    'How can I create an account?',
    'Visit the registration page when account registration is available.',
    3,
    FALSE

WHERE NOT EXISTS (
    SELECT 1 FROM faqs
    WHERE question = 'How can I create an account?'
);


INSERT INTO faqs
    (category, question, answer, sort_order, is_published)

SELECT
    'Support',
    'How can I contact SUE?',
    'Visit the Contact page for available contact information.',
    4,
    FALSE

WHERE NOT EXISTS (
    SELECT 1 FROM faqs
    WHERE question = 'How can I contact SUE?'
);

-- ==========================================
-- 006_delivery.sql
-- ==========================================
INSERT INTO delivery_methods
    (
        name,
        code,
        description,
        price,
        currency,
        is_pickup,
        is_active,
        sort_order
    )
VALUES
    (
        'Standard Delivery',
        'standard',
        'Standard delivery option.',
        0.00,
        'KES',
        FALSE,
        FALSE,
        1
    ),
    (
        'Express Delivery',
        'express',
        'Express delivery option.',
        0.00,
        'KES',
        FALSE,
        FALSE,
        2
    ),
    (
        'Pickup',
        'pickup',
        'Collection from a designated pickup location.',
        0.00,
        'KES',
        TRUE,
        FALSE,
        3
    )
ON DUPLICATE KEY UPDATE
    code = delivery_methods.code;

COMMIT;
