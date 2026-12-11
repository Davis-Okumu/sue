-- =========================================================
-- SUE - Books, Wellness & Growth
-- =========================================================
-- Migration: 023_newsletter_segments.sql
-- Module: Newsletter / Email Marketing
-- Database: MySQL 8.0.16+
--
-- Dependencies:
--   013_newsletter.sql
--   017_newsletter_consent_updates.sql
--   021_admin_auth.sql
--
-- Purpose:
--   1. Introduce reusable audience segments.
--   2. Support static and dynamic audience selection.
--   3. Persist structured audience filtering rules.
--   4. Support explicit subscriber membership.
--   5. Preserve administrator attribution.
--   6. Support optimistic concurrency control.
--   7. Prepare campaign audience references.
--
-- Segment membership is not marketing consent.
-- Existing subscriber records are not modified.
-- Existing consent records are not modified.
-- No subscriber information is duplicated.
-- No sample segments are inserted.
-- =========================================================


-- =========================================================
-- 1. NEWSLETTER AUDIENCE SEGMENTS
-- =========================================================

CREATE TABLE newsletter_segments (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    name VARCHAR(150) NOT NULL,

    slug VARCHAR(160)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    description VARCHAR(1000) NULL,

    segment_type ENUM(
        'static',
        'dynamic'
    ) NOT NULL DEFAULT 'static',

    status ENUM(
        'draft',
        'active',
        'archived'
    ) NOT NULL DEFAULT 'draft',

    rules_json JSON NULL,

    rules_schema_version SMALLINT UNSIGNED
        NOT NULL DEFAULT 1,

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

    UNIQUE KEY uq_newsletter_segments_slug (
        slug
    ),

    KEY idx_newsletter_segments_status (
        status,
        updated_at,
        id
    ),

    KEY idx_newsletter_segments_type (
        segment_type,
        status,
        id
    ),

    KEY idx_newsletter_segments_created_by (
        created_by_admin_id
    ),

    KEY idx_newsletter_segments_updated_by (
        updated_by_admin_id
    ),

    KEY idx_newsletter_segments_archived_by (
        archived_by_admin_id
    ),

    CONSTRAINT fk_newsletter_segments_created_by
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_segments_updated_by
        FOREIGN KEY (updated_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_segments_archived_by
        FOREIGN KEY (archived_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_newsletter_segments_name
        CHECK (
            CHAR_LENGTH(TRIM(name)) > 0
        ),

    CONSTRAINT chk_newsletter_segments_slug
        CHECK (
            CHAR_LENGTH(TRIM(slug)) > 0
        ),

    CONSTRAINT chk_newsletter_segments_revision
        CHECK (
            revision >= 1
        ),

    CONSTRAINT chk_newsletter_segments_schema
        CHECK (
            rules_schema_version >= 1
        ),

    CONSTRAINT chk_newsletter_segments_rules_type
        CHECK (
            rules_json IS NULL
            OR JSON_TYPE(rules_json) = 'OBJECT'
        ),

    CONSTRAINT chk_newsletter_segments_rules_mode
        CHECK (
            (
                segment_type = 'static'
                AND rules_json IS NULL
            )
            OR
            (
                segment_type = 'dynamic'
                AND rules_json IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_segments_active_rules
        CHECK (
            status <> 'active'
            OR segment_type = 'static'
            OR (
                rules_json IS NOT NULL
                AND JSON_LENGTH(rules_json) > 0
            )
        ),

    CONSTRAINT chk_newsletter_segments_archived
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
-- 2. STATIC SEGMENT MEMBERSHIP
-- =========================================================

CREATE TABLE newsletter_segment_members (

    segment_id BIGINT UNSIGNED NOT NULL,

    subscriber_id BIGINT UNSIGNED NOT NULL,

    added_by_admin_id BIGINT UNSIGNED NULL,

    added_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (
        segment_id,
        subscriber_id
    ),

    KEY idx_newsletter_segment_members_subscriber (
        subscriber_id,
        segment_id
    ),

    KEY idx_newsletter_segment_members_added (
        segment_id,
        added_at,
        subscriber_id
    ),

    KEY idx_newsletter_segment_members_admin (
        added_by_admin_id
    ),

    CONSTRAINT fk_newsletter_segment_members_segment
        FOREIGN KEY (segment_id)
        REFERENCES newsletter_segments (id)
        ON DELETE CASCADE,

    CONSTRAINT fk_newsletter_segment_members_subscriber
        FOREIGN KEY (subscriber_id)
        REFERENCES newsletter_subscribers (id)
        ON DELETE CASCADE,

    CONSTRAINT fk_newsletter_segment_members_admin
        FOREIGN KEY (added_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 3. DYNAMIC AUDIENCE RULE CONTRACT
-- =========================================================
--
-- Proposed rules schema version: 1
--
-- Rules are structured JSON objects.
-- They are not executable SQL expressions.
--
-- Example:
--
-- {
--   "match": "all",
--   "conditions": [
--     {
--       "field": "subscribedAt",
--       "operator": "onOrAfter",
--       "value": "2026-01-01T00:00:00Z"
--     },
--     {
--       "field": "consentVersion",
--       "operator": "equals",
--       "value": "v1"
--     }
--   ]
-- }
--
-- Initial approved fields:
--
--   subscribedAt
--   createdAt
--   consentAcceptedAt
--   consentVersion
--   privacyPolicyVersion
--
-- Initial date operators:
--
--   onOrAfter
--   before
--
-- Initial version operators:
--
--   equals
--   in
--
-- Supported match modes:
--
--   all
--   any
--
-- Application validation requirements:
--
--   Reject unknown fields and operators.
--   Reject unknown properties.
--   Reject raw SQL and executable expressions.
--   Require valid UTC date values.
--   Require non-empty condition arrays for activation.
--   Apply bounded condition counts and value lengths.
--   Compile approved rules into parameterized queries.
--   Do not permit arbitrary nested expressions.
--
-- Do not segment subscribers using health information,
-- private support messages or other sensitive attributes.
--
-- =========================================================


-- =========================================================
-- 4. MARKETING ELIGIBILITY REQUIREMENTS
-- =========================================================
--
-- A segment is an audience selection mechanism.
-- It is not evidence of marketing consent.
--
-- Every audience query must apply the central marketing
-- eligibility predicate independently of segment rules.
--
-- The predicate must require:
--
--   newsletter_subscribers.status = 'subscribed'
--   newsletter_subscribers.subscribed_at IS NOT NULL
--   newsletter_subscribers.consent_accepted_at IS NOT NULL
--   newsletter_subscribers.privacy_policy_version IS NOT NULL
--   newsletter_subscribers.consent_version IS NOT NULL
--
-- The central service must also enforce the applicable
-- consent version policy and delivery suppression rules.
--
-- Empty or invalid consent versions are not eligible.
--
-- Eligibility must be evaluated:
--
--   During audience preview.
--   During campaign recipient preparation.
--   Immediately before each delivery attempt.
--
-- Dynamic conditions must always be grouped underneath
-- the mandatory eligibility predicate.
--
-- A dynamic OR condition must never bypass consent.
--
-- Unsubscribing does not require deleting membership.
-- Unsubscribed subscribers are excluded from delivery.
--
-- No segment operation may subscribe a customer or
-- manufacture, replace or override consent.
--
-- =========================================================


-- =========================================================
-- 5. APPLICATION SERVICE REQUIREMENTS
-- =========================================================
--
-- Creation:
--   Create segments in draft status.
--   Static segments have no dynamic rules.
--   Dynamic segments begin with a validated rule object.
--
-- Activation:
--   Validate the complete segment definition.
--   Require a non-empty valid dynamic condition array.
--   Empty static segments may exist but resolve to zero
--   recipients until eligible members are added.
--
-- Updates:
--   Require the expected revision.
--   Lock the parent segment transactionally.
--   Increment revision for definition changes.
--   Increment revision for membership changes.
--
-- Segment type:
--   Treat segment_type as immutable after creation.
--   Create a new segment to change selection mode.
--
-- Membership:
--   Only static segments accept explicit membership.
--   Archived segments cannot accept membership changes.
--   Validate subscriber identifiers before insertion.
--   Duplicate membership is prevented by the primary key.
--   Membership changes do not modify subscriber consent.
--
-- Archiving:
--   Archived segments cannot be selected for new campaigns.
--   Preserve references required by campaign history.
--
-- Deletion:
--   Only eligible unused draft segments may be deleted.
--   Membership rows may cascade when a segment is deleted.
--   Subscriber records must never cascade from a segment.
--   Subscriber deletion removes associated memberships.
--
-- Campaign integration:
--   Store the selected segment identity and revision.
--   Snapshot the selected audience definition.
--   Prepare deduplicated recipient records.
--   Recheck consent and suppression before delivery.
--
-- The all-eligible-subscribers audience is a virtual
-- audience and does not require a persisted segment.
--
-- Cross-table rules, authorization and marketing
-- eligibility are enforced by the application service.
--
-- =========================================================
-- END OF MIGRATION
-- =========================================================
