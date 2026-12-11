-- =========================================================
-- SUE - Books, Wellness & Growth
-- =========================================================
-- Migration: 022_newsletter_templates.sql
-- Module: Newsletter / Email Marketing
-- Database: MySQL 8.0.16+
--
-- Dependencies:
--   021_admin_auth.sql
--
-- Purpose:
--   1. Introduce reusable newsletter templates.
--   2. Preserve versioned template content.
--   3. Support structured visual email editing.
--   4. Record administrator attribution.
--   5. Support optimistic concurrency control.
--   6. Prepare immutable campaign content references.
--
-- Existing subscriber records are not modified.
-- Existing migrations are not modified.
-- No sample templates are inserted.
-- =========================================================


-- =========================================================
-- 1. NEWSLETTER TEMPLATES
-- =========================================================

CREATE TABLE newsletter_templates (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    name VARCHAR(150) NOT NULL,

    slug VARCHAR(160)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    description VARCHAR(1000) NULL,

    category ENUM(
        'general',
        'announcement',
        'book_promotion',
        'wellness_program',
        'educational',
        'seasonal',
        'welcome',
        'custom'
    ) NOT NULL DEFAULT 'general',

    status ENUM(
        'draft',
        'published',
        'archived'
    ) NOT NULL DEFAULT 'draft',

    revision INT UNSIGNED NOT NULL DEFAULT 1,

    created_by_admin_id BIGINT UNSIGNED NULL,

    updated_by_admin_id BIGINT UNSIGNED NULL,

    archived_by_admin_id BIGINT UNSIGNED NULL,

    archived_at DATETIME NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_templates_slug (
        slug
    ),

    KEY idx_newsletter_templates_status (
        status,
        updated_at,
        id
    ),

    KEY idx_newsletter_templates_category (
        category,
        status,
        id
    ),

    KEY idx_newsletter_templates_created_by (
        created_by_admin_id
    ),

    KEY idx_newsletter_templates_updated_by (
        updated_by_admin_id
    ),

    KEY idx_newsletter_templates_archived_by (
        archived_by_admin_id
    ),

    CONSTRAINT fk_newsletter_templates_created_by
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_templates_updated_by
        FOREIGN KEY (updated_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_templates_archived_by
        FOREIGN KEY (archived_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_newsletter_templates_name
        CHECK (
            CHAR_LENGTH(TRIM(name)) > 0
        ),

    CONSTRAINT chk_newsletter_templates_slug
        CHECK (
            CHAR_LENGTH(TRIM(slug)) > 0
        ),

    CONSTRAINT chk_newsletter_templates_revision
        CHECK (
            revision >= 1
        ),

    CONSTRAINT chk_newsletter_templates_archived
        CHECK (
            (
                status = 'archived'
                AND archived_at IS NOT NULL
            )
            OR
            (
                status <> 'archived'
                AND archived_at IS NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 2. NEWSLETTER TEMPLATE VERSIONS
-- =========================================================

CREATE TABLE newsletter_template_versions (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    template_id BIGINT UNSIGNED NOT NULL,

    version_number INT UNSIGNED NOT NULL,

    status ENUM(
        'draft',
        'published',
        'superseded'
    ) NOT NULL DEFAULT 'draft',

    revision INT UNSIGNED NOT NULL DEFAULT 1,

    subject VARCHAR(255) NOT NULL DEFAULT '',

    preview_text VARCHAR(255) NULL,

    content_json JSON NOT NULL,

    design_json JSON NULL,

    html_content MEDIUMTEXT NULL,

    text_content MEDIUMTEXT NULL,

    content_schema_version SMALLINT UNSIGNED
        NOT NULL DEFAULT 1,

    renderer_version VARCHAR(50)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    content_hash CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    change_summary VARCHAR(1000) NULL,

    created_by_admin_id BIGINT UNSIGNED NULL,

    updated_by_admin_id BIGINT UNSIGNED NULL,

    published_by_admin_id BIGINT UNSIGNED NULL,

    published_at DATETIME NULL,

    superseded_at DATETIME NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    -- Nullable generated columns allow multiple historical
    -- versions while enforcing one current draft and one
    -- current published version per template.

    draft_template_id BIGINT UNSIGNED
        GENERATED ALWAYS AS (
            CASE
                WHEN status = 'draft'
                THEN template_id
                ELSE NULL
            END
        ) STORED,

    published_template_id BIGINT UNSIGNED
        GENERATED ALWAYS AS (
            CASE
                WHEN status = 'published'
                THEN template_id
                ELSE NULL
            END
        ) STORED,

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_template_version (
        template_id,
        version_number
    ),

    UNIQUE KEY uq_newsletter_template_draft (
        draft_template_id
    ),

    UNIQUE KEY uq_newsletter_template_published (
        published_template_id
    ),

    -- Supports future composite campaign foreign keys,
    -- ensuring a version belongs to the selected template.

    UNIQUE KEY uq_newsletter_template_version_identity (
        template_id,
        id
    ),

    KEY idx_newsletter_template_versions_status (
        template_id,
        status,
        version_number
    ),

    KEY idx_newsletter_template_versions_created_by (
        created_by_admin_id
    ),

    KEY idx_newsletter_template_versions_updated_by (
        updated_by_admin_id
    ),

    KEY idx_newsletter_template_versions_published_by (
        published_by_admin_id
    ),

    CONSTRAINT fk_newsletter_template_versions_template
        FOREIGN KEY (template_id)
        REFERENCES newsletter_templates (id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_newsletter_template_versions_created_by
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_template_versions_updated_by
        FOREIGN KEY (updated_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_template_versions_published_by
        FOREIGN KEY (published_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_newsletter_template_version_number
        CHECK (
            version_number >= 1
        ),

    CONSTRAINT chk_newsletter_template_version_revision
        CHECK (
            revision >= 1
        ),

    CONSTRAINT chk_newsletter_template_content_schema
        CHECK (
            content_schema_version >= 1
        ),

    CONSTRAINT chk_newsletter_template_content_json
        CHECK (
            JSON_TYPE(content_json) = 'OBJECT'
        ),

    CONSTRAINT chk_newsletter_template_design_json
        CHECK (
            design_json IS NULL
            OR JSON_TYPE(design_json) = 'OBJECT'
        ),

    CONSTRAINT chk_newsletter_template_content_hash
        CHECK (
            content_hash IS NULL
            OR CHAR_LENGTH(content_hash) = 64
        ),

    CONSTRAINT chk_newsletter_template_publication
        CHECK (
            (
                status = 'draft'
                AND published_at IS NULL
                AND superseded_at IS NULL
            )
            OR
            (
                status = 'published'
                AND published_at IS NOT NULL
                AND superseded_at IS NULL
            )
            OR
            (
                status = 'superseded'
                AND published_at IS NOT NULL
                AND superseded_at IS NOT NULL
                AND superseded_at >= published_at
            )
        ),

    CONSTRAINT chk_newsletter_template_rendered_content
        CHECK (
            status = 'draft'
            OR (
                CHAR_LENGTH(TRIM(subject)) > 0
                AND html_content IS NOT NULL
                AND CHAR_LENGTH(TRIM(html_content)) > 0
                AND text_content IS NOT NULL
                AND CHAR_LENGTH(TRIM(text_content)) > 0
                AND renderer_version IS NOT NULL
                AND CHAR_LENGTH(TRIM(renderer_version)) > 0
                AND content_hash IS NOT NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- APPLICATION SERVICE REQUIREMENTS
-- =========================================================
--
-- Template creation:
--   Create the template and its initial draft transactionally.
--
-- Version allocation:
--   Lock the parent template before allocating a new version.
--
-- Draft updates:
--   Require the expected revision and increment revision.
--
-- Publication:
--   Validate and render structured content.
--   Generate HTML and plain-text output server-side.
--   Calculate a canonical SHA256 content fingerprint.
--   Supersede the existing published version, if present.
--   Publish the draft within the same transaction.
--   Update the parent template lifecycle and revision.
--
-- Published content:
--   Published and superseded content must not be edited.
--   Create a new draft when content changes are required.
--
-- Archiving:
--   Archived templates cannot be selected for new campaigns.
--   Historical campaign references must remain valid.
--
-- Deletion:
--   Only eligible unpublished drafts may be removed.
--   Historical published versions must be preserved.
--
-- Security:
--   Validate JSON against the supported content block schema.
--   Escape personalized values during rendering.
--   Reject scripts, unsafe URLs and unsupported HTML.
--   Generate unsubscribe links during recipient rendering.
--   Never store subscriber tokens in reusable templates.
--
-- Cross-table lifecycle consistency and immutable content
-- rules are enforced by the future application service.
--
-- =========================================================
-- END OF MIGRATION
-- =========================================================
