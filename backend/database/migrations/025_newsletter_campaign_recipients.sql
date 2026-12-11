-- =========================================================
-- SUE DATABASE MIGRATION
-- =========================================================
-- Migration: 025_newsletter_campaign_recipients.sql
-- Module: Newsletter Campaigns
--
-- Purpose:
--   Persist campaign recipients, logical deliveries and
--   individual delivery attempts.
--
-- Dependencies:
--   013_newsletter.sql
--   017_newsletter_consent_updates.sql
--   018_newsletter_token_recovery.sql
--   019_background_jobs.sql
--   024_newsletter_campaigns.sql
--
-- All timestamps are interpreted as UTC.
--
-- This migration does not send emails.
-- =========================================================


-- =========================================================
-- 1. CAMPAIGN RECIPIENTS
-- =========================================================

CREATE TABLE newsletter_campaign_recipients (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    campaign_id BIGINT UNSIGNED NOT NULL,

    snapshot_id BIGINT UNSIGNED NOT NULL,

    subscriber_id BIGINT UNSIGNED NOT NULL,

    recipient_key CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    status ENUM(
        'pending',
        'eligible',
        'excluded',
        'cancelled'
    ) NOT NULL DEFAULT 'pending',

    selection_source ENUM(
        'all_eligible',
        'static_segment',
        'dynamic_segment'
    ) NOT NULL,

    consent_accepted_at DATETIME(6) NULL,

    privacy_policy_version VARCHAR(100) NULL,

    consent_version VARCHAR(100) NULL,

    eligibility_policy_version VARCHAR(100) NULL,

    eligibility_checked_at DATETIME(6) NULL,

    exclusion_code VARCHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    excluded_at DATETIME(6) NULL,

    cancelled_at DATETIME(6) NULL,

    prepared_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    updated_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_recipient_key (
        recipient_key
    ),

    UNIQUE KEY uq_newsletter_recipient_subscriber (
        campaign_id,
        subscriber_id
    ),

    UNIQUE KEY uq_newsletter_recipient_identity (
        campaign_id,
        id
    ),

    KEY idx_newsletter_recipient_snapshot (
        campaign_id,
        snapshot_id
    ),

    KEY idx_newsletter_recipient_status (
        campaign_id,
        status,
        id
    ),

    KEY idx_newsletter_recipient_subscriber (
        subscriber_id,
        campaign_id
    ),

    CONSTRAINT fk_newsletter_recipient_snapshot
        FOREIGN KEY (
            campaign_id,
            snapshot_id
        )
        REFERENCES newsletter_campaign_snapshots (
            campaign_id,
            id
        )
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_newsletter_recipient_subscriber
        FOREIGN KEY (subscriber_id)
        REFERENCES newsletter_subscribers (id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_newsletter_recipient_eligibility
        CHECK (
            status <> 'eligible'
            OR (
                consent_accepted_at IS NOT NULL
                AND privacy_policy_version IS NOT NULL
                AND consent_version IS NOT NULL
                AND eligibility_policy_version IS NOT NULL
                AND eligibility_checked_at IS NOT NULL
                AND exclusion_code IS NULL
                AND excluded_at IS NULL
                AND cancelled_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_recipient_exclusion
        CHECK (
            (
                status = 'excluded'
                AND exclusion_code IS NOT NULL
                AND excluded_at IS NOT NULL
            )
            OR (
                status <> 'excluded'
                AND exclusion_code IS NULL
                AND excluded_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_recipient_cancellation
        CHECK (
            (
                status = 'cancelled'
                AND cancelled_at IS NOT NULL
            )
            OR (
                status <> 'cancelled'
                AND cancelled_at IS NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 2. LOGICAL CAMPAIGN DELIVERIES
-- =========================================================

CREATE TABLE newsletter_campaign_deliveries (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    campaign_id BIGINT UNSIGNED NOT NULL,

    recipient_id BIGINT UNSIGNED NOT NULL,

    delivery_key CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    idempotency_key CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    status ENUM(
        'pending',
        'queued',
        'processing',
        'retry_wait',
        'accepted',
        'uncertain',
        'failed',
        'suppressed',
        'cancelled'
    ) NOT NULL DEFAULT 'pending',

    provider VARCHAR(50)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    provider_message_id VARCHAR(255)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    attempt_count SMALLINT UNSIGNED
        NOT NULL DEFAULT 0,

    max_attempts SMALLINT UNSIGNED
        NOT NULL DEFAULT 5,

    claim_version BIGINT UNSIGNED
        NOT NULL DEFAULT 0,

    lease_owner VARCHAR(128)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    lease_token CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    claimed_at DATETIME(6) NULL,

    lease_expires_at DATETIME(6) NULL,

    queued_at DATETIME(6) NULL,

    next_attempt_at DATETIME(6) NULL,

    last_attempt_at DATETIME(6) NULL,

    last_consent_checked_at DATETIME(6) NULL,

    accepted_at DATETIME(6) NULL,

    uncertain_at DATETIME(6) NULL,

    failed_at DATETIME(6) NULL,

    suppressed_at DATETIME(6) NULL,

    cancelled_at DATETIME(6) NULL,

    failure_code VARCHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    suppression_code VARCHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    updated_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_delivery_key (
        delivery_key
    ),

    UNIQUE KEY uq_newsletter_delivery_idempotency (
        idempotency_key
    ),

    UNIQUE KEY uq_newsletter_delivery_recipient (
        recipient_id
    ),

    UNIQUE KEY uq_newsletter_delivery_provider_message (
        provider,
        provider_message_id
    ),

    KEY idx_newsletter_delivery_recipient_identity (
        campaign_id,
        recipient_id
    ),

    KEY idx_newsletter_delivery_campaign_status (
        campaign_id,
        status,
        id
    ),

    KEY idx_newsletter_delivery_due (
        status,
        next_attempt_at,
        id
    ),

    KEY idx_newsletter_delivery_expired_lease (
        status,
        lease_expires_at,
        id
    ),

    CONSTRAINT fk_newsletter_delivery_recipient
        FOREIGN KEY (
            campaign_id,
            recipient_id
        )
        REFERENCES newsletter_campaign_recipients (
            campaign_id,
            id
        )
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_newsletter_delivery_attempt_limit
        CHECK (
            max_attempts BETWEEN 1 AND 20
            AND attempt_count <= max_attempts
        ),

    CONSTRAINT chk_newsletter_delivery_lease
        CHECK (
            (
                status = 'processing'
                AND lease_owner IS NOT NULL
                AND lease_token IS NOT NULL
                AND claimed_at IS NOT NULL
                AND lease_expires_at IS NOT NULL
                AND lease_expires_at > claimed_at
                AND claim_version > 0
            )
            OR (
                status <> 'processing'
                AND lease_owner IS NULL
                AND lease_token IS NULL
                AND claimed_at IS NULL
                AND lease_expires_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_schedule
        CHECK (
            (
                status IN ('queued', 'retry_wait')
                AND next_attempt_at IS NOT NULL
                AND queued_at IS NOT NULL
                AND attempt_count < max_attempts
            )
            OR (
                status NOT IN ('queued', 'retry_wait')
                AND next_attempt_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_retry
        CHECK (
            status <> 'retry_wait'
            OR (
                attempt_count > 0
                AND last_attempt_at IS NOT NULL
                AND failure_code IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_attempt_time
        CHECK (
            (
                attempt_count = 0
                AND last_attempt_at IS NULL
            )
            OR (
                attempt_count > 0
                AND last_attempt_at IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_provider
        CHECK (
            provider_message_id IS NULL
            OR provider IS NOT NULL
        ),

    CONSTRAINT chk_newsletter_delivery_accepted
        CHECK (
            (
                status = 'accepted'
                AND accepted_at IS NOT NULL
                AND provider IS NOT NULL
                AND attempt_count > 0
                AND last_consent_checked_at IS NOT NULL
            )
            OR (
                status <> 'accepted'
                AND accepted_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_uncertain
        CHECK (
            (
                status = 'uncertain'
                AND uncertain_at IS NOT NULL
                AND attempt_count > 0
                AND provider IS NOT NULL
            )
            OR (
                status <> 'uncertain'
                AND uncertain_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_failed
        CHECK (
            (
                status = 'failed'
                AND failed_at IS NOT NULL
                AND failure_code IS NOT NULL
            )
            OR (
                status <> 'failed'
                AND failed_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_suppressed
        CHECK (
            (
                status = 'suppressed'
                AND suppressed_at IS NOT NULL
                AND suppression_code IS NOT NULL
            )
            OR (
                status <> 'suppressed'
                AND suppressed_at IS NULL
                AND suppression_code IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_delivery_cancelled
        CHECK (
            (
                status = 'cancelled'
                AND cancelled_at IS NOT NULL
            )
            OR (
                status <> 'cancelled'
                AND cancelled_at IS NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 3. DELIVERY ATTEMPT HISTORY
-- =========================================================

CREATE TABLE newsletter_campaign_delivery_attempts (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    delivery_id BIGINT UNSIGNED NOT NULL,

    attempt_number SMALLINT UNSIGNED NOT NULL,

    attempt_key CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    claim_version BIGINT UNSIGNED NOT NULL,

    provider VARCHAR(50)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    provider_idempotency_key VARCHAR(128)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    provider_message_id VARCHAR(255)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    status ENUM(
        'started',
        'accepted',
        'retryable_failure',
        'permanent_failure',
        'uncertain',
        'aborted'
    ) NOT NULL DEFAULT 'started',

    consent_checked_at DATETIME(6) NOT NULL,

    consent_version VARCHAR(100) NOT NULL,

    eligibility_policy_version VARCHAR(100) NOT NULL,

    started_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    submission_started_at DATETIME(6) NULL,

    finished_at DATETIME(6) NULL,

    provider_http_status SMALLINT UNSIGNED NULL,

    failure_code VARCHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NULL,

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_attempt_number (
        delivery_id,
        attempt_number
    ),

    UNIQUE KEY uq_newsletter_attempt_key (
        attempt_key
    ),

    KEY idx_newsletter_attempt_provider_message (
        provider,
        provider_message_id
    ),

    KEY idx_newsletter_attempt_provider_idempotency (
        provider,
        provider_idempotency_key
    ),

    KEY idx_newsletter_attempt_unfinished (
        status,
        started_at,
        id
    ),

    CONSTRAINT fk_newsletter_attempt_delivery
        FOREIGN KEY (delivery_id)
        REFERENCES newsletter_campaign_deliveries (id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_newsletter_attempt_number
        CHECK (
            attempt_number BETWEEN 1 AND 20
            AND claim_version > 0
        ),

    CONSTRAINT chk_newsletter_attempt_completion
        CHECK (
            (
                status = 'started'
                AND finished_at IS NULL
            )
            OR (
                status <> 'started'
                AND finished_at IS NOT NULL
                AND finished_at >= started_at
            )
        ),

    CONSTRAINT chk_newsletter_attempt_submission
        CHECK (
            submission_started_at IS NULL
            OR (
                submission_started_at >= started_at
                AND (
                    finished_at IS NULL
                    OR finished_at >= submission_started_at
                )
            )
        ),

    CONSTRAINT chk_newsletter_attempt_accepted
        CHECK (
            status <> 'accepted'
            OR (
                submission_started_at IS NOT NULL
                AND failure_code IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_attempt_uncertain
        CHECK (
            status <> 'uncertain'
            OR submission_started_at IS NOT NULL
        ),

    CONSTRAINT chk_newsletter_attempt_failure
        CHECK (
            status NOT IN (
                'retryable_failure',
                'permanent_failure',
                'uncertain',
                'aborted'
            )
            OR failure_code IS NOT NULL
        ),

    CONSTRAINT chk_newsletter_attempt_http_status
        CHECK (
            provider_http_status IS NULL
            OR provider_http_status BETWEEN 100 AND 599
        ),

    CONSTRAINT chk_newsletter_attempt_consent_time
        CHECK (
            consent_checked_at <= started_at
        ),

    CONSTRAINT chk_newsletter_attempt_aborted
        CHECK (
            status <> 'aborted'
            OR submission_started_at IS NULL
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- APPLICATION SERVICE CONTRACT
-- =========================================================
--
-- Recipient preparation:
--   Use the approved immutable campaign snapshot.
--   Freeze static segment membership during approval.
--   Resolve dynamic rules from the frozen audience definition.
--   Deduplicate by campaign and subscriber.
--   Do not create recipients from arbitrary uploaded addresses.
--   Membership does not establish marketing consent.
--
-- Eligibility:
--   Recheck current subscription status.
--   Recheck current marketing consent.
--   Recheck current consent policy requirements.
--   Recheck current suppression records.
--   Never send to unsubscribed or suppressed subscribers.
--   Resolve the current email address from the subscriber.
--   Do not duplicate recipient email addresses in these tables.
--
-- Queue preparation:
--   Create one logical delivery per eligible recipient.
--   Generate a stable delivery idempotency key.
--   Require a valid campaign lifecycle state.
--   Do not queue scheduled campaigns before their due time.
--
-- Worker claims:
--   Claim due deliveries transactionally.
--   Increment claim_version for each new claim.
--   Assign a unique lease token and expiry timestamp.
--   Verify claim ownership before every state mutation.
--   Use bounded worker concurrency.
--   Never rely on a lease alone for external idempotency.
--
-- Delivery attempts:
--   Lock the delivery before allocating an attempt number.
--   Increment attempt_count and insert the attempt atomically.
--   Record the provider submission intent before network I/O.
--   Recheck consent immediately before provider submission.
--   Generate recipient-specific unsubscribe links at send time.
--   Do not store plaintext subscriber tokens.
--   Do not store provider credentials.
--   Do not store complete provider request or response bodies.
--
-- Idempotency:
--   Reuse the logical provider idempotency key where supported.
--   Do not generate a fresh key for an ambiguous retry.
--   Respect the provider's actual idempotency retention window.
--   Reconcile ambiguous provider outcomes before recovery.
--   Do not blindly retry ambiguous provider outcomes.
--
-- Expired worker leases:
--   Inspect the unfinished attempt before reclaiming.
--   If submission may have occurred, mark the outcome uncertain.
--   Do not automatically resend an uncertain delivery.
--
-- Retry scheduling:
--   Retry only definitively retryable failures.
--   Use bounded exponential backoff and jitter.
--   Respect provider rate limits.
--   Enforce maximum attempt counts.
--   Recheck eligibility before every retry.
--
-- Provider acceptance:
--   Provider acceptance is not proof of inbox delivery.
--   Delivery events are recorded by a subsequent migration.
--   Accepted emails cannot be recalled.
--
-- Cancellation:
--   Prevent new recipient claims after campaign cancellation.
--   Preserve accepted and uncertain delivery outcomes.
--   In-flight submissions may still complete.
--
-- History:
--   Insert one row for every allocated attempt.
--   Finalize a started attempt only once.
--   Never overwrite a completed attempt.
--   Never delete attempt history during ordinary operations.
--
-- Privacy:
--   Subscriber deletion is restricted while history references
--   the subscriber. A separate authorized retention and erasure
--   workflow must resolve these relationships.
--   Restrict access to delivery records.
--   Use controlled failure codes instead of raw provider errors.
--
-- Cross-table lifecycle consistency, worker fencing, consent,
-- suppression, idempotency and retry rules require application
-- service enforcement.
--
-- =========================================================
-- END OF MIGRATION
-- =========================================================
