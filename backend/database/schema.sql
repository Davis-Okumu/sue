-- SUE Books, Wellness & Growth
-- MySQL 8 database schema
-- Generated from authoritative migrations
-- Generated: 2026-11-28 09:56:44
-- Intended for a fresh database.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ==========================================
-- 001_customers.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS customers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL UNIQUE,
    phone VARCHAR(30) NULL,
    password_hash VARCHAR(255) NULL,
    status ENUM('active', 'suspended', 'inactive')
        NOT NULL DEFAULT 'active',
    email_verified_at DATETIME NULL,
    auth_version INT UNSIGNED NOT NULL DEFAULT 1,
    failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS customer_preferences (
    customer_id BIGINT UNSIGNED PRIMARY KEY,
    newsletter_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    sms_notifications BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 002_authentication.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS customer_sessions (
    session_id VARCHAR(128)
        COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    expires INT UNSIGNED NOT NULL,
    data MEDIUMTEXT COLLATE utf8mb4_bin NOT NULL,

    INDEX idx_session_expiry (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS auth_codes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NOT NULL,
    purpose ENUM('email_verification', 'phone_verification')
        NOT NULL,
    code_hash VARCHAR(255) NOT NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_auth_codes_customer (customer_id, purpose),
    INDEX idx_auth_codes_expiry (expires_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_reset_expiry (expires_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 003_books.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS book_categories (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    description TEXT NULL,
    image_url VARCHAR(1000) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS books (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_id BIGINT UNSIGNED NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    author VARCHAR(255) NOT NULL,
    isbn VARCHAR(20) NULL UNIQUE,
    short_description VARCHAR(1000) NULL,
    description TEXT NULL,
    price DECIMAL(12,2) NOT NULL,
    compare_at_price DECIMAL(12,2) NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    stock_quantity INT UNSIGNED NOT NULL DEFAULT 0,
    cover_image VARCHAR(1000) NULL,
    images JSON NULL,
    publisher VARCHAR(255) NULL,
    publication_date DATE NULL,
    page_count INT UNSIGNED NULL,
    language VARCHAR(80) NOT NULL DEFAULT 'English',
    format VARCHAR(80) NULL,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    status ENUM('draft', 'published', 'archived')
        NOT NULL DEFAULT 'draft',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (price >= 0),
    CHECK (compare_at_price IS NULL OR compare_at_price >= 0),

    INDEX idx_books_category (category_id),
    INDEX idx_books_status (status, is_featured),
    INDEX idx_books_price (price),

    FOREIGN KEY (category_id)
        REFERENCES book_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 004_programs.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS programs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    category VARCHAR(150) NULL,
    short_description VARCHAR(1000) NULL,
    description TEXT NULL,
    facilitator VARCHAR(255) NULL,
    image_url VARCHAR(1000) NULL,
    delivery_format ENUM('online', 'in_person', 'hybrid')
        NOT NULL DEFAULT 'online',
    location VARCHAR(255) NULL,
    duration_minutes INT UNSIGNED NULL,
    start_at DATETIME NULL,
    end_at DATETIME NULL,
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    capacity INT UNSIGNED NULL,
    registration_open BOOLEAN NOT NULL DEFAULT FALSE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    benefits JSON NULL,
    curriculum JSON NULL,
    status ENUM(
        'draft',
        'published',
        'coming_soon',
        'completed',
        'cancelled',
        'archived'
    ) NOT NULL DEFAULT 'draft',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (price >= 0),
    CHECK (end_at IS NULL OR start_at IS NULL OR end_at >= start_at),

    INDEX idx_programs_status (status, is_featured),
    INDEX idx_programs_start (start_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS program_registrations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    registration_number VARCHAR(50) NOT NULL UNIQUE,
    program_id BIGINT UNSIGNED NOT NULL,
    customer_id BIGINT UNSIGNED NOT NULL,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    status ENUM(
        'pending',
        'confirmed',
        'cancelled',
        'completed'
    ) NOT NULL DEFAULT 'pending',
    payment_status ENUM(
        'unpaid',
        'pending',
        'paid',
        'failed',
        'refunded'
    ) NOT NULL DEFAULT 'unpaid',
    registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (amount >= 0),

    UNIQUE KEY uq_program_customer (program_id, customer_id),

    INDEX idx_registration_customer (customer_id, status),

    FOREIGN KEY (program_id)
        REFERENCES programs(id) ON DELETE RESTRICT,

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 005_blog.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS blog_categories (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    description TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS blog_articles (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_id BIGINT UNSIGNED NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    author VARCHAR(255) NOT NULL,
    excerpt TEXT NULL,
    content LONGTEXT NOT NULL,
    image_url VARCHAR(1000) NULL,
    tags JSON NULL,
    reading_time_minutes INT UNSIGNED NULL,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    status ENUM('draft', 'published', 'archived')
        NOT NULL DEFAULT 'draft',
    published_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_blog_publication (status, published_at),
    INDEX idx_blog_category (category_id),

    FOREIGN KEY (category_id)
        REFERENCES blog_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 006_carts.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS carts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NULL,
    guest_token_hash CHAR(64) NULL UNIQUE,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    coupon_code VARCHAR(50) NULL,
    delivery_method_id BIGINT UNSIGNED NULL,
    status ENUM('active', 'converted', 'abandoned')
        NOT NULL DEFAULT 'active',
    expires_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (
        (customer_id IS NOT NULL AND guest_token_hash IS NULL)
        OR
        (customer_id IS NULL AND guest_token_hash IS NOT NULL)
    ),

    INDEX idx_cart_customer (customer_id, status),
    INDEX idx_cart_expiry (expires_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS cart_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    cart_id BIGINT UNSIGNED NOT NULL,
    book_id BIGINT UNSIGNED NOT NULL,
    quantity INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (quantity > 0),

    UNIQUE KEY uq_cart_book (cart_id, book_id),

    FOREIGN KEY (cart_id)
        REFERENCES carts(id) ON DELETE CASCADE,

    FOREIGN KEY (book_id)
        REFERENCES books(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 007_delivery.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS delivery_methods (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(1000) NULL,
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    estimated_delivery VARCHAR(150) NULL,
    is_pickup BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 008_coupons.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS coupons (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(500) NULL,
    discount_type ENUM('percentage', 'fixed') NOT NULL,
    discount_value DECIMAL(12,2) NOT NULL,
    minimum_order_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    usage_limit INT UNSIGNED NULL,
    used_count INT UNSIGNED NOT NULL DEFAULT 0,
    starts_at DATETIME NULL,
    expires_at DATETIME NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (discount_value > 0),
    CHECK (minimum_order_amount >= 0),
    CHECK (
        discount_type <> 'percentage'
        OR discount_value <= 100
    ),
    CHECK (
        expires_at IS NULL
        OR starts_at IS NULL
        OR expires_at > starts_at
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 009_orders.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS orders (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(50) NOT NULL UNIQUE,
    customer_id BIGINT UNSIGNED NULL,
    cart_id BIGINT UNSIGNED NULL UNIQUE,
    delivery_method_id BIGINT UNSIGNED NULL,
    coupon_id BIGINT UNSIGNED NULL,

    customer_name VARCHAR(255) NOT NULL,
    customer_email VARCHAR(254) NOT NULL,
    customer_phone VARCHAR(30) NULL,

    delivery_address VARCHAR(500) NULL,
    delivery_city VARCHAR(150) NULL,
    delivery_county VARCHAR(150) NULL,
    delivery_country CHAR(2) NOT NULL DEFAULT 'KE',
    delivery_notes VARCHAR(1000) NULL,

    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    delivery_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',

    status ENUM(
        'pending_payment',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded'
    ) NOT NULL DEFAULT 'pending_payment',

    payment_status ENUM(
        'unpaid',
        'pending',
        'paid',
        'failed',
        'refunded'
    ) NOT NULL DEFAULT 'unpaid',

    tracking_number VARCHAR(150) NULL,
    tracking_url VARCHAR(1000) NULL,
    customer_notes TEXT NULL,
    expires_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (subtotal >= 0),
    CHECK (discount_amount >= 0),
    CHECK (delivery_amount >= 0),
    CHECK (total_amount >= 0),

    INDEX idx_orders_customer (customer_id, created_at),
    INDEX idx_orders_status (status, created_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE SET NULL,

    FOREIGN KEY (cart_id)
        REFERENCES carts(id) ON DELETE SET NULL,

    FOREIGN KEY (delivery_method_id)
        REFERENCES delivery_methods(id) ON DELETE SET NULL,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT UNSIGNED NOT NULL,
    book_id BIGINT UNSIGNED NULL,
    book_title VARCHAR(255) NOT NULL,
    book_author VARCHAR(255) NULL,
    book_image VARCHAR(1000) NULL,
    quantity INT UNSIGNED NOT NULL,
    unit_price DECIMAL(12,2) NOT NULL,
    total_price DECIMAL(12,2) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (quantity > 0),
    CHECK (unit_price >= 0),
    CHECK (total_price >= 0),

    FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE,

    FOREIGN KEY (book_id)
        REFERENCES books(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 010_payments.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS payments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payment_reference VARCHAR(100) NOT NULL UNIQUE,
    order_id BIGINT UNSIGNED NULL,
    program_registration_id BIGINT UNSIGNED NULL,
    method VARCHAR(50) NOT NULL DEFAULT 'sandbox',
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    status ENUM(
        'pending',
        'completed',
        'failed',
        'cancelled',
        'refunded'
    ) NOT NULL DEFAULT 'pending',
    is_test BOOLEAN NOT NULL DEFAULT TRUE,
    completed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (amount >= 0),
    CHECK (is_test = TRUE),
    CHECK (
        (order_id IS NOT NULL AND program_registration_id IS NULL)
        OR
        (order_id IS NULL AND program_registration_id IS NOT NULL)
    ),

    INDEX idx_payments_order (order_id),
    INDEX idx_payments_registration (program_registration_id),

    FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE RESTRICT,

    FOREIGN KEY (program_registration_id)
        REFERENCES program_registrations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 011_content.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS website_pages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    page_key VARCHAR(100) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    content JSON NULL,
    seo_title VARCHAR(255) NULL,
    seo_description VARCHAR(500) NULL,
    og_image VARCHAR(1000) NULL,
    version VARCHAR(50) NULL,
    effective_date DATE NULL,
    status ENUM('draft', 'published')
        NOT NULL DEFAULT 'draft',
    published_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 012_support.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS faqs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(150) NOT NULL,
    question VARCHAR(500) NOT NULL,
    answer TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_faq_category (category, is_published)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS contact_messages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(30) NULL,
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    status ENUM('new', 'read', 'resolved')
        NOT NULL DEFAULT 'new',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_contact_status (status, created_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 013_newsletter.sql
-- ==========================================
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    name VARCHAR(255) NULL,
    status ENUM('pending', 'subscribed', 'unsubscribed')
        NOT NULL DEFAULT 'pending',
    confirmation_token_hash CHAR(64) NULL UNIQUE,
    confirmation_expires_at DATETIME NULL,
    unsubscribe_token_hash CHAR(64) NULL UNIQUE,
    subscribed_at DATETIME NULL,
    unsubscribed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- ==========================================
-- 014_customer_account_updates.sql
-- ==========================================
ALTER TABLE customers
    ADD COLUMN terms_accepted_at DATETIME NULL,
    ADD COLUMN privacy_accepted_at DATETIME NULL,
    ADD COLUMN terms_version VARCHAR(50) NULL,
    ADD COLUMN privacy_policy_version VARCHAR(50) NULL;

ALTER TABLE customer_preferences
    ADD COLUMN marketing_emails BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN marketing_sms BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN order_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN program_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN language VARCHAR(10) NOT NULL DEFAULT 'en',
    ADD COLUMN timezone VARCHAR(100) NOT NULL DEFAULT 'Africa/Nairobi',
    ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'KES';

-- ==========================================
-- 015_support_knowledge_base.sql
-- ==========================================
-- ==================================================
-- SUE DATABASE MIGRATION
-- ==================================================
-- Migration: 015_support_knowledge_base.sql
--
-- Module: Customer Support
--
-- Purpose:
--   1. Create dedicated knowledge base categories.
--   2. Create dedicated knowledge base articles.
--   3. Support published article retrieval.
--   4. Support featured and popular articles.
--   5. Support category-based related articles.
--   6. Support search, sorting and pagination.
--   7. Preserve existing FAQ and Contact tables.
--
-- Dependencies:
--   MySQL 8.0.16+ with InnoDB.
--
-- Existing tables are not modified.
-- No sample or fictional content is inserted.
-- ==================================================


-- ==================================================
-- 1. SUPPORT KNOWLEDGE BASE CATEGORIES
-- ==================================================

CREATE TABLE IF NOT EXISTS support_categories (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    -- Public URL-compatible identifier.

    slug VARCHAR(128) NOT NULL,

    -- Category presentation.

    title VARCHAR(200) NOT NULL,

    description VARCHAR(1000) NULL,

    icon VARCHAR(50) NULL,

    -- Publication and visibility controls.

    is_active BOOLEAN NOT NULL DEFAULT FALSE,

    is_featured BOOLEAN NOT NULL DEFAULT FALSE,

    -- Display ordering.

    sort_order INT NOT NULL DEFAULT 0,

    -- Record timestamps.

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    -- ==============================================
    -- UNIQUE CONSTRAINTS
    -- ==============================================

    UNIQUE KEY uq_support_category_slug (
        slug
    ),

    -- ==============================================
    -- DATA INTEGRITY CONSTRAINTS
    -- ==============================================

    CONSTRAINT chk_support_category_slug
        CHECK (
            CHAR_LENGTH(TRIM(slug)) > 0
            AND slug = TRIM(slug)
        ),

    CONSTRAINT chk_support_category_title
        CHECK (
            CHAR_LENGTH(TRIM(title)) > 0
        ),

    CONSTRAINT chk_support_category_active
        CHECK (
            is_active IN (0, 1)
        ),

    CONSTRAINT chk_support_category_featured
        CHECK (
            is_featured IN (0, 1)
        ),

    -- ==============================================
    -- INDEXES
    -- ==============================================

    -- Public category listing and stable ordering.

    INDEX idx_support_categories_active_sort (
        is_active,
        sort_order,
        id
    ),

    -- Featured category listing.

    INDEX idx_support_categories_featured (
        is_active,
        is_featured,
        sort_order,
        id
    ),

    -- Alphabetical category retrieval.

    INDEX idx_support_categories_title (
        is_active,
        title,
        id
    )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- ==================================================
-- 2. SUPPORT KNOWLEDGE BASE ARTICLES
-- ==================================================

CREATE TABLE IF NOT EXISTS support_articles (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    -- Parent knowledge base category.

    category_id BIGINT UNSIGNED NOT NULL,

    -- Public URL-compatible identifier.

    slug VARCHAR(128) NOT NULL,

    -- Article presentation.

    title VARCHAR(300) NOT NULL,

    question VARCHAR(500) NULL,

    excerpt VARCHAR(500) NULL,

    -- ==============================================
    -- ARTICLE CONTENT
    -- ==============================================

    -- Plain-text answer.
    --
    -- May be NULL when structured paragraphs
    -- provide the article content.

    answer LONGTEXT NULL,

    -- Structured article paragraphs.
    --
    -- Expected format:
    -- JSON array of strings.

    paragraphs JSON NULL,

    -- ==============================================
    -- SEARCH AND CLASSIFICATION
    -- ==============================================

    -- Expected format:
    -- JSON array of keyword strings.

    keywords JSON NULL,

    -- Expected format:
    -- JSON array of tag strings.

    tags JSON NULL,

    -- Optional structured article action.
    --
    -- Expected format:
    -- JSON object.
    --
    -- Action destinations must be validated
    -- by the application service.

    action JSON NULL,

    -- ==============================================
    -- ARTICLE PROMOTION
    -- ==============================================

    is_featured BOOLEAN NOT NULL DEFAULT FALSE,

    is_popular BOOLEAN NOT NULL DEFAULT FALSE,

    -- ==============================================
    -- ARTICLE ORDERING AND STATISTICS
    -- ==============================================

    sort_order INT NOT NULL DEFAULT 0,

    view_count BIGINT UNSIGNED NOT NULL DEFAULT 0,

    -- ==============================================
    -- PUBLICATION LIFECYCLE
    -- ==============================================

    status ENUM(
        'draft',
        'published',
        'archived'
    ) NOT NULL DEFAULT 'draft',

    published_at DATETIME NULL,

    -- ==============================================
    -- RECORD TIMESTAMPS
    -- ==============================================

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    -- ==============================================
    -- UNIQUE CONSTRAINTS
    -- ==============================================

    UNIQUE KEY uq_support_article_slug (
        slug
    ),

    -- ==============================================
    -- BASIC DATA INTEGRITY
    -- ==============================================

    CONSTRAINT chk_support_article_slug
        CHECK (
            CHAR_LENGTH(TRIM(slug)) > 0
            AND slug = TRIM(slug)
        ),

    CONSTRAINT chk_support_article_title
        CHECK (
            CHAR_LENGTH(TRIM(title)) > 0
        ),

    CONSTRAINT chk_support_article_featured
        CHECK (
            is_featured IN (0, 1)
        ),

    CONSTRAINT chk_support_article_popular
        CHECK (
            is_popular IN (0, 1)
        ),

    -- ==============================================
    -- JSON FIELD INTEGRITY
    -- ==============================================

    CONSTRAINT chk_support_article_paragraphs
        CHECK (
            paragraphs IS NULL
            OR (
                JSON_TYPE(paragraphs) = 'ARRAY'
                AND JSON_LENGTH(paragraphs) <= 100
            )
        ),

    CONSTRAINT chk_support_article_keywords
        CHECK (
            keywords IS NULL
            OR (
                JSON_TYPE(keywords) = 'ARRAY'
                AND JSON_LENGTH(keywords) <= 50
            )
        ),

    CONSTRAINT chk_support_article_tags
        CHECK (
            tags IS NULL
            OR (
                JSON_TYPE(tags) = 'ARRAY'
                AND JSON_LENGTH(tags) <= 30
            )
        ),

    CONSTRAINT chk_support_article_action
        CHECK (
            action IS NULL
            OR JSON_TYPE(action) = 'OBJECT'
        ),

    -- ==============================================
    -- CONTENT LENGTH
    -- ==============================================

    CONSTRAINT chk_support_article_answer_length
        CHECK (
            answer IS NULL
            OR CHAR_LENGTH(answer) <= 20000
        ),

    -- ==============================================
    -- PUBLICATION REQUIREMENTS
    -- ==============================================

    -- Published articles must have a publication
    -- timestamp.

    CONSTRAINT chk_support_article_publication
        CHECK (
            status <> 'published'
            OR published_at IS NOT NULL
        ),

    -- Published articles must contain either a
    -- non-empty answer or structured paragraphs.
    --
    -- Draft articles may remain incomplete.

    CONSTRAINT chk_support_article_content
        CHECK (
            status <> 'published'
            OR (
                COALESCE(
                    CHAR_LENGTH(TRIM(answer)),
                    0
                ) > 0

                OR

                COALESCE(
                    JSON_LENGTH(paragraphs),
                    0
                ) > 0
            )
        ),

    -- ==============================================
    -- PUBLIC ARTICLE LISTING INDEX
    -- ==============================================

    -- Supports default article ordering.

    INDEX idx_support_articles_status_sort (
        status,
        sort_order,
        id
    ),

    -- ==============================================
    -- CATEGORY ARTICLE INDEX
    -- ==============================================

    -- Supports:
    --   Category article listing.
    --   Published category article counts.
    --   Related articles.

    INDEX idx_support_articles_category (
        category_id,
        status,
        sort_order,
        id
    ),

    -- ==============================================
    -- PUBLICATION DATE INDEX
    -- ==============================================

    -- Supports newest and oldest article sorting.

    INDEX idx_support_articles_publication (
        status,
        published_at,
        id
    ),

    -- ==============================================
    -- CATEGORY PUBLICATION INDEX
    -- ==============================================

    INDEX idx_support_articles_category_date (
        category_id,
        status,
        published_at,
        id
    ),

    -- ==============================================
    -- FEATURED ARTICLE INDEX
    -- ==============================================

    INDEX idx_support_articles_featured (
        status,
        is_featured,
        sort_order,
        id
    ),

    -- ==============================================
    -- POPULAR ARTICLE INDEX
    -- ==============================================

    INDEX idx_support_articles_popular (
        status,
        is_popular,
        sort_order,
        id
    ),

    -- ==============================================
    -- VIEW COUNT INDEX
    -- ==============================================

    -- Supports internal popularity analytics.

    INDEX idx_support_articles_views (
        status,
        view_count,
        id
    ),

    -- ==============================================
    -- ALPHABETICAL ARTICLE INDEXES
    -- ==============================================

    INDEX idx_support_articles_title (
        status,
        title,
        id
    ),

    INDEX idx_support_articles_category_title (
        category_id,
        status,
        title,
        id
    ),

    -- ==============================================
    -- FULL-TEXT SEARCH INDEX
    -- ==============================================

    -- Supports relevance-based text search.
    --
    -- Structured JSON fields require additional
    -- application-level or SQL search handling.

    FULLTEXT KEY ft_support_articles_search (
        title,
        question,
        excerpt,
        answer
    ),

    -- ==============================================
    -- FOREIGN KEY CONSTRAINTS
    -- ==============================================

    -- Prevent accidental deletion of a category
    -- while knowledge base articles reference it.

    CONSTRAINT fk_support_article_category
        FOREIGN KEY (category_id)
        REFERENCES support_categories(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- ==================================================
-- END OF MIGRATION
-- ==================================================
--
-- Tables introduced:
--
--   support_categories
--   support_articles
--
-- Existing tables preserved:
--
--   faqs
--   contact_messages
--   website_pages
--
-- No seed data inserted.
-- No existing tables altered.
-- No existing records modified.
--
-- ==================================================

-- ==========================================
-- 016_contact_message_updates.sql
-- ==========================================
-- ==================================================
-- SUE DATABASE MIGRATION
-- ==================================================
-- Migration: 016_contact_message_updates.sql
--
-- Module: Customer Support
--
-- Purpose:
--   1. Extend existing contact message storage.
--   2. Support enquiry category classification.
--   3. Record privacy policy acknowledgement.
--   4. Record the acknowledged policy version.
--   5. Improve administrative message filtering.
--   6. Support customer-associated message retrieval.
--   7. Preserve historical contact messages.
--
-- Dependencies:
--   001_customers.sql
--   011_content.sql
--   012_support.sql
--   014_customer_account_updates.sql
--
-- Database:
--   MySQL 8.0.16+ with InnoDB.
--
-- Existing contact message records are preserved.
-- Existing customer foreign keys are preserved.
-- Existing message statuses are preserved.
--
-- No historical consent records are fabricated.
-- No contact submission feature is enabled.
-- ==================================================


-- ==================================================
-- 1. EXTEND CONTACT MESSAGE STORAGE
-- ==================================================

ALTER TABLE contact_messages

    -- ==============================================
    -- ENQUIRY CATEGORY
    -- ==============================================

    -- Stores the validated enquiry category
    -- identifier selected through the Contact form.
    --
    -- Category identifiers are resolved against
    -- published Contact configuration.
    --
    -- Historical records may have no category.

    ADD COLUMN category VARCHAR(150) NULL
        AFTER phone,

    -- ==============================================
    -- PRIVACY ACKNOWLEDGEMENT TIMESTAMP
    -- ==============================================

    -- Records when the server accepted an explicit
    -- privacy policy acknowledgement.
    --
    -- The timestamp must be generated by the server
    -- or database, not supplied by the customer.
    --
    -- Historical records remain NULL when no
    -- acknowledgement evidence exists.

    ADD COLUMN privacy_accepted_at DATETIME NULL
        AFTER message,

    -- ==============================================
    -- PRIVACY POLICY VERSION
    -- ==============================================

    -- Records the published privacy policy version
    -- acknowledged by the person submitting the
    -- contact enquiry.
    --
    -- Matches:
    --   website_pages.version
    --   customers.privacy_policy_version
    --
    -- Historical records remain NULL.

    ADD COLUMN privacy_policy_version VARCHAR(50) NULL
        AFTER privacy_accepted_at,

    -- ==============================================
    -- CATEGORY INTEGRITY
    -- ==============================================

    -- A category may be NULL for historical records.
    --
    -- Non-NULL categories must not be empty or
    -- consist entirely of ordinary spaces.

    ADD CONSTRAINT chk_contact_message_category
        CHECK (
            category IS NULL
            OR CHAR_LENGTH(TRIM(category)) > 0
        ),

    -- ==============================================
    -- PRIVACY POLICY VERSION INTEGRITY
    -- ==============================================

    -- A policy version may be NULL for historical
    -- records without acknowledgement evidence.
    --
    -- Non-NULL versions must contain a value.

    ADD CONSTRAINT chk_contact_message_privacy_version
        CHECK (
            privacy_policy_version IS NULL
            OR CHAR_LENGTH(
                TRIM(privacy_policy_version)
            ) > 0
        ),

    -- ==============================================
    -- PRIVACY ACKNOWLEDGEMENT CONSISTENCY
    -- ==============================================

    -- The acknowledgement timestamp and policy
    -- version must either both exist or both be NULL.
    --
    -- Prevents incomplete acknowledgement records.
    --
    -- Valid:
    --   timestamp NULL, version NULL
    --   timestamp present, version present
    --
    -- Invalid:
    --   timestamp present, version NULL
    --   timestamp NULL, version present

    ADD CONSTRAINT chk_contact_message_privacy_pair
        CHECK (
            (
                privacy_accepted_at IS NULL
                AND privacy_policy_version IS NULL
            )
            OR
            (
                privacy_accepted_at IS NOT NULL
                AND privacy_policy_version IS NOT NULL
            )
        ),

    -- ==============================================
    -- CATEGORY AND STATUS INDEX
    -- ==============================================

    -- Supports administrative filtering by:
    --   enquiry category
    --   message status
    --   creation date
    --
    -- Includes the primary identifier for stable
    -- pagination when timestamps are identical.

    ADD INDEX idx_contact_category_status_created (
        category,
        status,
        created_at,
        id
    ),

    -- ==============================================
    -- CUSTOMER MESSAGE HISTORY INDEX
    -- ==============================================

    -- Supports customer-associated message
    -- retrieval and chronological ordering.
    --
    -- Does not replace or modify the existing
    -- customer foreign key.

    ADD INDEX idx_contact_customer_created (
        customer_id,
        created_at,
        id
    ),

    -- ==============================================
    -- PRIVACY POLICY AUDIT INDEX
    -- ==============================================

    -- Supports restricted administrative review
    -- of recorded privacy policy acknowledgements.

    ADD INDEX idx_contact_privacy_version_accepted (
        privacy_policy_version,
        privacy_accepted_at,
        id
    );


-- ==================================================
-- END OF MIGRATION
-- ==================================================
--
-- Modified table:
--
--   contact_messages
--
-- New columns:
--
--   category
--   privacy_accepted_at
--   privacy_policy_version
--
-- New integrity constraints:
--
--   chk_contact_message_category
--   chk_contact_message_privacy_version
--   chk_contact_message_privacy_pair
--
-- New indexes:
--
--   idx_contact_category_status_created
--   idx_contact_customer_created
--   idx_contact_privacy_version_accepted
--
-- Preserved:
--
--   Existing contact messages
--   Existing customer associations
--   Existing customer foreign key
--   Existing message statuses
--   Existing creation timestamps
--   Existing modification timestamps
--   Existing idx_contact_status index
--
-- No existing columns removed.
-- No existing records deleted.
-- No historical consent data fabricated.
-- No sample contact messages inserted.
-- ==================================================

-- ==================================================
-- SUE DATABASE MIGRATION
-- ==================================================
-- Migration: 017_newsletter_consent_updates.sql
-- Module: Newsletter
--
-- Dependencies:
--   013_newsletter.sql
--
-- Database: MySQL 8.0.16+
--
-- Purpose:
--   1. Persist explicit newsletter consent.
--   2. Record the accepted privacy policy version.
--   3. Record newsletter consent wording version.
--   4. Persist confirmation request cooldowns.
--   5. Support confirmation request rate limiting.
--
-- Historical consent is not fabricated.
-- Existing subscriber records are preserved.
-- ==================================================

ALTER TABLE newsletter_subscribers

    ADD COLUMN consent_accepted_at
        DATETIME NULL,

    ADD COLUMN privacy_policy_version
        VARCHAR(50) NULL,

    ADD COLUMN consent_version
        VARCHAR(50) NULL,

    ADD COLUMN confirmation_requested_at
        DATETIME NULL,

    ADD COLUMN confirmation_request_count
        INT UNSIGNED NOT NULL DEFAULT 0,

    ADD COLUMN confirmation_window_started_at
        DATETIME NULL,

    ADD INDEX idx_newsletter_confirmation_cleanup (
        status,
        confirmation_expires_at
    ),

    ADD INDEX idx_newsletter_delivery_batch (
        status,
        id
    ),

    ADD CONSTRAINT chk_newsletter_consent_consistency
        CHECK (
            (
                consent_accepted_at IS NULL
                AND privacy_policy_version IS NULL
                AND consent_version IS NULL
            )
            OR
            (
                consent_accepted_at IS NOT NULL
                AND privacy_policy_version IS NOT NULL
                AND consent_version IS NOT NULL
            )
        );

-- ==================================================
-- END OF MIGRATION
-- ==================================================

-- =====================================================
-- SUE - Newsletter Token Recovery
-- Migration: 018_newsletter_token_recovery.sql
-- =====================================================

CREATE TABLE newsletter_token_recovery (
    subscriber_id BIGINT UNSIGNED NOT NULL,

    token_hash CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    encryption_version VARCHAR(10)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    encryption_key_id VARCHAR(32)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    encryption_iv CHAR(24)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    encryption_auth_tag CHAR(32)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    encrypted_token CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    welcome_status ENUM(
        'pending',
        'accepted',
        'failed',
        'cancelled'
    ) NOT NULL DEFAULT 'pending',

    welcome_attempt_count INT UNSIGNED
        NOT NULL DEFAULT 0,

    welcome_last_attempt_at DATETIME NULL,

    welcome_accepted_at DATETIME NULL,

    created_at DATETIME
        NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME
        NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (subscriber_id),

    KEY idx_newsletter_recovery_delivery (
        welcome_status,
        welcome_last_attempt_at,
        subscriber_id
    ),

    KEY idx_newsletter_recovery_key (
        encryption_key_id,
        subscriber_id
    ),

    CONSTRAINT fk_newsletter_recovery_subscriber
        FOREIGN KEY (subscriber_id)
        REFERENCES newsletter_subscribers (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_newsletter_recovery_version
        CHECK (encryption_version = 'v1'),

    CONSTRAINT chk_newsletter_recovery_accepted
        CHECK (
            (
                welcome_status = 'accepted'
                AND welcome_accepted_at IS NOT NULL
            )
            OR
            (
                welcome_status <> 'accepted'
                AND welcome_accepted_at IS NULL
            )
        )
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- SUE - Background Job Infrastructure
-- Migration: 019_background_jobs.sql
-- =====================================================

CREATE TABLE background_job_locks (
    job_name VARCHAR(80) NOT NULL,

    owner_id CHAR(36) NOT NULL,

    run_id CHAR(36) NOT NULL,

    acquired_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    heartbeat_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (job_name),

    UNIQUE KEY uq_background_job_lock_run (
        run_id
    ),

    KEY idx_background_job_lock_owner (
        owner_id
    ),

    KEY idx_background_job_lock_heartbeat (
        heartbeat_at
    )
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


CREATE TABLE background_job_runs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    run_id CHAR(36) NOT NULL,

    job_name VARCHAR(80) NOT NULL,

    owner_id CHAR(36) NOT NULL,

    category VARCHAR(40) NOT NULL,

    trigger_type ENUM(
        'scheduled',
        'startup',
        'manual'
    ) NOT NULL,

    status ENUM(
        'running',
        'succeeded',
        'failed',
        'skipped',
        'timed_out',
        'cancelled',
        'interrupted'
    ) NOT NULL,

    batch_size INT UNSIGNED NOT NULL,

    started_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    finished_at DATETIME(3) NULL,

    duration_ms BIGINT UNSIGNED NULL,

    error_code VARCHAR(100) NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    UNIQUE KEY uq_background_job_run_id (
        run_id
    ),

    KEY idx_background_job_runs_name_date (
        job_name,
        started_at
    ),

    KEY idx_background_job_runs_status_date (
        status,
        started_at
    ),

    KEY idx_background_job_runs_owner (
        owner_id,
        status
    ),

    KEY idx_background_job_runs_finished (
        finished_at
    )
)
ENGINE = InnoDB
DEFAULT CHARSET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


-- ==========================================
-- 020_inventory.sql
-- ==========================================

-- ==========================================================
-- SUE - Inventory Reservations and Movement History
-- Migration: 020_inventory.sql
-- ==========================================================


-- ==========================================================
-- 1. INVENTORY RESERVATIONS
-- ==========================================================

CREATE TABLE IF NOT EXISTS inventory_reservations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    order_id BIGINT UNSIGNED NOT NULL,

    book_id BIGINT UNSIGNED NOT NULL,

    quantity INT UNSIGNED NOT NULL,

    status ENUM(
        'reserved',
        'committed',
        'released'
    ) NOT NULL DEFAULT 'reserved',

    expires_at DATETIME NOT NULL,

    reserved_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    committed_at DATETIME NULL,

    released_at DATETIME NULL,

    release_reason ENUM(
        'order_expired',
        'order_cancelled',
        'payment_failed',
        'administrative'
    ) NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_inventory_reservation_order_book (
        order_id,
        book_id
    ),

    INDEX idx_inventory_reservation_expiry (
        status,
        expires_at,
        id
    ),

    INDEX idx_inventory_reservation_book (
        book_id,
        status
    ),

    INDEX idx_inventory_reservation_order (
        order_id,
        status
    ),

    CONSTRAINT fk_inventory_reservation_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_inventory_reservation_book
        FOREIGN KEY (book_id)
        REFERENCES books(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_inventory_reservation_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_inventory_reservation_expiry
        CHECK (expires_at > reserved_at),

    CONSTRAINT chk_inventory_reservation_state
        CHECK (
            (
                status = 'reserved'
                AND committed_at IS NULL
                AND released_at IS NULL
                AND release_reason IS NULL
            )
            OR
            (
                status = 'committed'
                AND committed_at IS NOT NULL
                AND released_at IS NULL
                AND release_reason IS NULL
            )
            OR
            (
                status = 'released'
                AND committed_at IS NULL
                AND released_at IS NOT NULL
                AND release_reason IS NOT NULL
            )
        ),

    CONSTRAINT chk_inventory_reservation_commit_time
        CHECK (
            committed_at IS NULL
            OR committed_at >= reserved_at
        ),

    CONSTRAINT chk_inventory_reservation_release_time
        CHECK (
            released_at IS NULL
            OR released_at >= reserved_at
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- ==========================================================
-- 2. INVENTORY MOVEMENT HISTORY
-- ==========================================================

CREATE TABLE IF NOT EXISTS inventory_movements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    book_id BIGINT UNSIGNED NOT NULL,

    order_id BIGINT UNSIGNED NULL,

    reservation_id BIGINT UNSIGNED NULL,

    movement_type ENUM(
        'reservation',
        'reservation_commit',
        'reservation_release',
        'restock',
        'sale_return',
        'adjustment_increase',
        'adjustment_decrease',
        'damage',
        'loss'
    ) NOT NULL,

    quantity INT UNSIGNED NOT NULL,

    quantity_delta BIGINT NOT NULL,

    stock_before INT UNSIGNED NOT NULL,

    stock_after INT UNSIGNED NOT NULL,

    source ENUM(
        'checkout',
        'payment',
        'customer',
        'administrator',
        'background_job',
        'system'
    ) NOT NULL,

    reference VARCHAR(150) NULL,

    reason VARCHAR(500) NULL,

    idempotency_key VARCHAR(128)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_inventory_movement_idempotency (
        idempotency_key
    ),

    UNIQUE KEY uq_inventory_reservation_movement (
        reservation_id,
        movement_type
    ),

    INDEX idx_inventory_movement_book (
        book_id,
        created_at,
        id
    ),

    INDEX idx_inventory_movement_order (
        order_id,
        created_at
    ),

    INDEX idx_inventory_movement_type (
        movement_type,
        created_at
    ),

    INDEX idx_inventory_movement_created (
        created_at,
        id
    ),

    CONSTRAINT fk_inventory_movement_book
        FOREIGN KEY (book_id)
        REFERENCES books(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_inventory_movement_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_inventory_movement_reservation
        FOREIGN KEY (reservation_id)
        REFERENCES inventory_reservations(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_inventory_movement_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_inventory_movement_balance
        CHECK (
            CAST(stock_before AS SIGNED)
            + quantity_delta
            = CAST(stock_after AS SIGNED)
        ),

    CONSTRAINT chk_inventory_movement_direction
        CHECK (
            (
                movement_type IN (
                    'reservation',
                    'adjustment_decrease',
                    'damage',
                    'loss'
                )
                AND quantity_delta = -CAST(quantity AS SIGNED)
            )
            OR
            (
                movement_type IN (
                    'reservation_release',
                    'restock',
                    'sale_return',
                    'adjustment_increase'
                )
                AND quantity_delta = CAST(quantity AS SIGNED)
            )
            OR
            (
                movement_type = 'reservation_commit'
                AND quantity_delta = 0
            )
        ),

    CONSTRAINT chk_inventory_movement_reservation
        CHECK (
            (
                movement_type IN (
                    'reservation',
                    'reservation_commit',
                    'reservation_release'
                )
                AND reservation_id IS NOT NULL
                AND order_id IS NOT NULL
            )
            OR
            (
                movement_type NOT IN (
                    'reservation',
                    'reservation_commit',
                    'reservation_release'
                )
                AND reservation_id IS NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;

-- Migration 021: Administrator authentication

-- SUE administrator authentication
-- All administrator accounts have full access.

CREATE TABLE IF NOT EXISTS admin_users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    status ENUM('active', 'inactive')
        NOT NULL DEFAULT 'active',
    last_login_at DATETIME NULL,
    password_changed_at DATETIME NULL,
    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_admin_users_email (email),
    KEY idx_admin_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_sessions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    admin_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_admin_sessions_token (token_hash),
    KEY idx_admin_sessions_admin (admin_id),
    KEY idx_admin_sessions_expiry (expires_at),

    CONSTRAINT fk_admin_sessions_admin
        FOREIGN KEY (admin_id)
        REFERENCES admin_users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
