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
