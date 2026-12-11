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