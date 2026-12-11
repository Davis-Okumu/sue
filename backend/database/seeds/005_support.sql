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
