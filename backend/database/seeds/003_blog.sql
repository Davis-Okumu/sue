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
