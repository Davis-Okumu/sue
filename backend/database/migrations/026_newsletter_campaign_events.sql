-- =========================================================
-- SUE DATABASE MIGRATION 026
-- Newsletter campaign events and suppressions
-- All timestamps are interpreted as UTC.
-- =========================================================

CREATE TABLE newsletter_webhook_events (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    provider VARCHAR(50)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    provider_event_id VARCHAR(255)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    provider_message_id VARCHAR(255)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    event_type VARCHAR(100)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    payload_hash CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    status ENUM(
        'pending',
        'processing',
        'processed',
        'unmatched',
        'ignored',
        'failed'
    ) NOT NULL DEFAULT 'pending',

    signature_verified_at DATETIME(6) NOT NULL,

    provider_occurred_at DATETIME(6) NULL,

    received_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    processed_at DATETIME(6) NULL,

    next_attempt_at DATETIME(6) NULL,

    attempt_count SMALLINT UNSIGNED
        NOT NULL DEFAULT 0,

    lease_token CHAR(36)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    lease_expires_at DATETIME(6) NULL,

    failure_code VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    normalized_data JSON NULL,

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    updated_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_nl_webhook_provider_event (
        provider,
        provider_event_id
    ),

    KEY idx_nl_webhook_provider_message (
        provider,
        provider_message_id
    ),

    KEY idx_nl_webhook_processing (
        status,
        next_attempt_at,
        id
    ),

    KEY idx_nl_webhook_lease (
        status,
        lease_expires_at,
        id
    ),

    CONSTRAINT chk_nl_webhook_hash
        CHECK (CHAR_LENGTH(payload_hash) = 64),

    CONSTRAINT chk_nl_webhook_attempts
        CHECK (attempt_count <= 20),

    CONSTRAINT chk_nl_webhook_data
        CHECK (
            normalized_data IS NULL
            OR JSON_TYPE(normalized_data) = 'OBJECT'
        ),

    CONSTRAINT chk_nl_webhook_lease
        CHECK (
            (
                status = 'processing'
                AND lease_token IS NOT NULL
                AND lease_expires_at IS NOT NULL
            )
            OR (
                status <> 'processing'
                AND lease_token IS NULL
                AND lease_expires_at IS NULL
            )
        ),

    CONSTRAINT chk_nl_webhook_completion
        CHECK (
            (
                status IN ('processed', 'ignored')
                AND processed_at IS NOT NULL
            )
            OR (
                status NOT IN ('processed', 'ignored')
                AND processed_at IS NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE newsletter_campaign_events (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    delivery_id BIGINT UNSIGNED NOT NULL,

    webhook_event_id BIGINT UNSIGNED NULL,

    event_key CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    event_type ENUM(
        'accepted',
        'delivered',
        'delivery_delayed',
        'bounced',
        'complained',
        'opened',
        'clicked',
        'unsubscribed',
        'failed',
        'suppressed'
    ) NOT NULL,

    event_source ENUM(
        'provider',
        'application',
        'reconciliation'
    ) NOT NULL,

    bounce_type ENUM(
        'hard',
        'soft',
        'unknown'
    ) NULL,

    reason_code VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    link_key CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    occurred_at DATETIME(6) NOT NULL,

    recorded_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_nl_campaign_event_key (
        event_key
    ),

    UNIQUE KEY uq_nl_campaign_webhook_event (
        webhook_event_id
    ),

    KEY idx_nl_campaign_event_delivery (
        delivery_id,
        event_type,
        occurred_at
    ),

    KEY idx_nl_campaign_event_type (
        event_type,
        occurred_at,
        id
    ),

    CONSTRAINT fk_nl_campaign_event_delivery
        FOREIGN KEY (delivery_id)
        REFERENCES newsletter_campaign_deliveries (id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_nl_campaign_event_webhook
        FOREIGN KEY (webhook_event_id)
        REFERENCES newsletter_webhook_events (id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_nl_campaign_event_key
        CHECK (CHAR_LENGTH(event_key) = 64),

    CONSTRAINT chk_nl_campaign_event_bounce
        CHECK (
            (
                event_type = 'bounced'
                AND bounce_type IS NOT NULL
            )
            OR (
                event_type <> 'bounced'
                AND bounce_type IS NULL
            )
        ),

    CONSTRAINT chk_nl_campaign_event_link
        CHECK (
            event_type = 'clicked'
            OR link_key IS NULL
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE newsletter_suppressions (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    subscriber_id BIGINT UNSIGNED NULL,

    source_event_id BIGINT UNSIGNED NULL,

    address_hash CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    hash_key_version SMALLINT UNSIGNED NOT NULL,

    reason ENUM(
        'unsubscribe',
        'hard_bounce',
        'complaint',
        'manual',
        'provider_suppression',
        'invalid_address'
    ) NOT NULL,

    source ENUM(
        'subscriber',
        'provider',
        'administrator',
        'system'
    ) NOT NULL,

    status ENUM(
        'active',
        'released'
    ) NOT NULL DEFAULT 'active',

    reason_code VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    created_by_admin_id BIGINT UNSIGNED NULL,

    released_by_admin_id BIGINT UNSIGNED NULL,

    suppressed_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    released_at DATETIME(6) NULL,

    release_reason VARCHAR(500) NULL,

    active_address_hash CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (
            CASE
                WHEN status = 'active'
                THEN address_hash
                ELSE NULL
            END
        ) STORED,

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    updated_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_nl_active_suppression (
        hash_key_version,
        active_address_hash,
        reason
    ),

    KEY idx_nl_suppression_subscriber (
        subscriber_id,
        status,
        reason
    ),

    KEY idx_nl_suppression_lookup (
        hash_key_version,
        address_hash,
        status
    ),

    KEY idx_nl_suppression_source_event (
        source_event_id
    ),

    CONSTRAINT fk_nl_suppression_subscriber
        FOREIGN KEY (subscriber_id)
        REFERENCES newsletter_subscribers (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_nl_suppression_event
        FOREIGN KEY (source_event_id)
        REFERENCES newsletter_campaign_events (id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_nl_suppression_creator
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_nl_suppression_releaser
        FOREIGN KEY (released_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_nl_suppression_hash
        CHECK (CHAR_LENGTH(address_hash) = 64),

    CONSTRAINT chk_nl_suppression_hash_version
        CHECK (hash_key_version >= 1),

    CONSTRAINT chk_nl_suppression_release
        CHECK (
            (
                status = 'active'
                AND released_at IS NULL
                AND release_reason IS NULL
            )
            OR (
                status = 'released'
                AND released_at IS NOT NULL
                AND released_at >= suppressed_at
                AND release_reason IS NOT NULL
                AND CHAR_LENGTH(TRIM(release_reason)) > 0
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- APPLICATION CONTRACT
-- =========================================================
--
-- Verify webhook signatures before persistence.
-- Reject unauthenticated webhook requests.
-- Deduplicate events by provider and provider event ID.
-- Persist only allowlisted normalized event data.
-- Do not store raw webhook payloads or credentials.
-- Retain unmatched events for bounded reconciliation.
-- Do not infer inbox delivery from provider acceptance.
-- Handle duplicate and out-of-order provider events.
-- Derive analytics from immutable event history.
-- Count unique deliveries separately from total events.
-- Do not enable open or click tracking by default.
-- Tracking requires appropriate disclosure and consent.
-- Hard bounces and complaints require suppression.
-- Unsubscribe must prevent subsequent marketing delivery.
-- Use keyed HMAC-SHA256 for normalized address hashes.
-- Retain hash key versions during key rotation.
-- Check all applicable active suppression reasons.
-- Never release a suppression merely to increase reach.
-- Suppression release does not establish marketing consent.
-- Provider complaint restrictions must remain respected.
-- Do not automatically reactivate unsubscribed recipients.
-- Implement retention and authorized privacy workflows.
--
-- =========================================================
