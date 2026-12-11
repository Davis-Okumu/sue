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
