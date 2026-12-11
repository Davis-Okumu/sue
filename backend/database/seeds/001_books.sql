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
