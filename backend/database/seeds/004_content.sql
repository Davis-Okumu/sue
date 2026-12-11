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
