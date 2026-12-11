-- =========================================================
-- SUE DATABASE MIGRATION 027
-- Newsletter automation definitions and executions
-- All timestamps are interpreted as UTC.
-- =========================================================

CREATE TABLE newsletter_automations (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    automation_key CHAR(36)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    name VARCHAR(150) NOT NULL,

    slug VARCHAR(160)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    description VARCHAR(1000) NULL,

    status ENUM(
        'draft',
        'active',
        'paused',
        'archived'
    ) NOT NULL DEFAULT 'draft',

    trigger_type ENUM(
        'subscription_confirmed',
        'scheduled',
        'segment_entered',
        'manual'
    ) NOT NULL,

    trigger_config JSON NOT NULL,

    audience_config JSON NOT NULL,

    schedule_config JSON NULL,

    template_version_id BIGINT UNSIGNED NOT NULL,

    delay_seconds INT UNSIGNED NOT NULL DEFAULT 0,

    cooldown_seconds INT UNSIGNED NOT NULL DEFAULT 86400,

    max_executions_per_subscriber INT UNSIGNED
        NOT NULL DEFAULT 1,

    revision INT UNSIGNED NOT NULL DEFAULT 1,

    created_by_admin_id BIGINT UNSIGNED NULL,

    updated_by_admin_id BIGINT UNSIGNED NULL,

    activated_at DATETIME(6) NULL,

    paused_at DATETIME(6) NULL,

    archived_at DATETIME(6) NULL,

    next_run_at DATETIME(6) NULL,

    last_run_at DATETIME(6) NULL,

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    updated_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_nl_automation_key (
        automation_key
    ),

    UNIQUE KEY uq_nl_automation_slug (
        slug
    ),

    KEY idx_nl_automation_status (
        status,
        trigger_type,
        id
    ),

    KEY idx_nl_automation_due (
        status,
        next_run_at,
        id
    ),

    KEY idx_nl_automation_template (
        template_version_id
    ),

    CONSTRAINT fk_nl_automation_template
        FOREIGN KEY (template_version_id)
        REFERENCES newsletter_template_versions (id),

    CONSTRAINT fk_nl_automation_creator
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_nl_automation_updater
        FOREIGN KEY (updated_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_nl_automation_name
        CHECK (CHAR_LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_nl_automation_slug
        CHECK (CHAR_LENGTH(TRIM(slug)) > 0),

    CONSTRAINT chk_nl_automation_revision
        CHECK (revision >= 1),

    CONSTRAINT chk_nl_automation_trigger
        CHECK (JSON_TYPE(trigger_config) = 'OBJECT'),

    CONSTRAINT chk_nl_automation_audience
        CHECK (JSON_TYPE(audience_config) = 'OBJECT'),

    CONSTRAINT chk_nl_automation_schedule
        CHECK (
            (
                trigger_type = 'scheduled'
                AND schedule_config IS NOT NULL
                AND JSON_TYPE(schedule_config) = 'OBJECT'
            )
            OR (
                trigger_type <> 'scheduled'
                AND schedule_config IS NULL
            )
        ),

    CONSTRAINT chk_nl_automation_limits
        CHECK (
            delay_seconds <= 2592000
            AND cooldown_seconds <= 31536000
            AND max_executions_per_subscriber
                BETWEEN 1 AND 365
        ),

    CONSTRAINT chk_nl_automation_activation
        CHECK (
            status <> 'active'
            OR activated_at IS NOT NULL
        ),

    CONSTRAINT chk_nl_automation_pause
        CHECK (
            (
                status = 'paused'
                AND paused_at IS NOT NULL
            )
            OR (
                status <> 'paused'
                AND paused_at IS NULL
            )
        ),

    CONSTRAINT chk_nl_automation_archive
        CHECK (
            (
                status = 'archived'
                AND archived_at IS NOT NULL
            )
            OR (
                status <> 'archived'
                AND archived_at IS NULL
            )
        ),

    CONSTRAINT chk_nl_automation_next_run
        CHECK (
            next_run_at IS NULL
            OR (
                status = 'active'
                AND trigger_type = 'scheduled'
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE newsletter_automation_executions (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    automation_id BIGINT UNSIGNED NOT NULL,

    subscriber_id BIGINT UNSIGNED NOT NULL,

    template_version_id BIGINT UNSIGNED NOT NULL,

    campaign_id BIGINT UNSIGNED NULL,

    execution_key CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    trigger_key CHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    automation_revision INT UNSIGNED NOT NULL,

    execution_snapshot JSON NOT NULL,

    status ENUM(
        'pending',
        'processing',
        'campaign_created',
        'completed',
        'skipped',
        'failed',
        'cancelled'
    ) NOT NULL DEFAULT 'pending',

    attempt_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,

    max_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 5,

    claim_version BIGINT UNSIGNED NOT NULL DEFAULT 0,

    lease_owner VARCHAR(128)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    lease_token CHAR(36)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    claimed_at DATETIME(6) NULL,

    lease_expires_at DATETIME(6) NULL,

    triggered_at DATETIME(6) NOT NULL,

    scheduled_at DATETIME(6) NOT NULL,

    next_attempt_at DATETIME(6) NULL,

    consent_checked_at DATETIME(6) NULL,

    campaign_created_at DATETIME(6) NULL,

    finished_at DATETIME(6) NULL,

    outcome_code VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NULL,

    created_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    updated_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_nl_automation_execution (
        execution_key
    ),

    UNIQUE KEY uq_nl_automation_trigger_subscriber (
        automation_id,
        subscriber_id,
        trigger_key
    ),

    UNIQUE KEY uq_nl_automation_execution_campaign (
        campaign_id
    ),

    KEY idx_nl_automation_execution_due (
        status,
        next_attempt_at,
        id
    ),

    KEY idx_nl_automation_execution_lease (
        status,
        lease_expires_at,
        id
    ),

    KEY idx_nl_automation_execution_history (
        automation_id,
        subscriber_id,
        triggered_at
    ),

    KEY idx_nl_automation_execution_subscriber (
        subscriber_id,
        status,
        id
    ),

    CONSTRAINT fk_nl_execution_automation
        FOREIGN KEY (automation_id)
        REFERENCES newsletter_automations (id),

    CONSTRAINT fk_nl_execution_subscriber
        FOREIGN KEY (subscriber_id)
        REFERENCES newsletter_subscribers (id),

    CONSTRAINT fk_nl_execution_template
        FOREIGN KEY (template_version_id)
        REFERENCES newsletter_template_versions (id),

    CONSTRAINT fk_nl_execution_campaign
        FOREIGN KEY (campaign_id)
        REFERENCES newsletter_campaigns (id),

    CONSTRAINT chk_nl_execution_revision
        CHECK (automation_revision >= 1),

    CONSTRAINT chk_nl_execution_snapshot
        CHECK (JSON_TYPE(execution_snapshot) = 'OBJECT'),

    CONSTRAINT chk_nl_execution_attempts
        CHECK (
            max_attempts BETWEEN 1 AND 20
            AND attempt_count <= max_attempts
        ),

    CONSTRAINT chk_nl_execution_schedule
        CHECK (scheduled_at >= triggered_at),

    CONSTRAINT chk_nl_execution_lease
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

    CONSTRAINT chk_nl_execution_retry
        CHECK (
            (
                status = 'pending'
                AND next_attempt_at IS NOT NULL
                AND next_attempt_at >= scheduled_at
                AND attempt_count < max_attempts
            )
            OR (
                status <> 'pending'
                AND next_attempt_at IS NULL
            )
        ),

    CONSTRAINT chk_nl_execution_campaign_time
        CHECK (
            (
                campaign_id IS NULL
                AND campaign_created_at IS NULL
            )
            OR (
                campaign_id IS NOT NULL
                AND campaign_created_at IS NOT NULL
                AND consent_checked_at IS NOT NULL
            )
        ),

    CONSTRAINT chk_nl_execution_campaign_state
        CHECK (
            status NOT IN ('campaign_created', 'completed')
            OR campaign_id IS NOT NULL
        ),

    CONSTRAINT chk_nl_execution_completion
        CHECK (
            (
                status IN (
                    'completed',
                    'skipped',
                    'failed',
                    'cancelled'
                )
                AND finished_at IS NOT NULL
                AND finished_at >= triggered_at
            )
            OR (
                status NOT IN (
                    'completed',
                    'skipped',
                    'failed',
                    'cancelled'
                )
                AND finished_at IS NULL
            )
        ),

    CONSTRAINT chk_nl_execution_outcome
        CHECK (
            status NOT IN (
                'skipped',
                'failed',
                'cancelled'
            )
            OR outcome_code IS NOT NULL
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE newsletter_automation_history (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    automation_id BIGINT UNSIGNED NOT NULL,

    actor_admin_id BIGINT UNSIGNED NULL,

    actor_type ENUM(
        'administrator',
        'system'
    ) NOT NULL,

    action ENUM(
        'created',
        'updated',
        'activated',
        'paused',
        'archived',
        'triggered',
        'execution_skipped',
        'execution_failed',
        'execution_completed'
    ) NOT NULL,

    previous_status ENUM(
        'draft',
        'active',
        'paused',
        'archived'
    ) NULL,

    new_status ENUM(
        'draft',
        'active',
        'paused',
        'archived'
    ) NULL,

    automation_revision INT UNSIGNED NOT NULL,

    metadata JSON NULL,

    occurred_at DATETIME(6)
        NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    KEY idx_nl_automation_history (
        automation_id,
        occurred_at,
        id
    ),

    KEY idx_nl_automation_history_actor (
        actor_admin_id,
        occurred_at
    ),

    CONSTRAINT fk_nl_automation_history_parent
        FOREIGN KEY (automation_id)
        REFERENCES newsletter_automations (id),

    CONSTRAINT fk_nl_automation_history_actor
        FOREIGN KEY (actor_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_nl_automation_history_revision
        CHECK (automation_revision >= 1),

    CONSTRAINT chk_nl_automation_history_metadata
        CHECK (
            metadata IS NULL
            OR JSON_TYPE(metadata) = 'OBJECT'
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- APPLICATION CONTRACT
-- =========================================================
--
-- Automations start in draft status.
-- Activation requires a valid published template version.
-- Validate trigger, schedule and audience configurations.
-- Never interpret arbitrary SQL or executable code from JSON.
-- Use immutable execution snapshots.
-- Deduplicate executions using deterministic trigger keys.
-- Lock the automation before allocating new executions.
-- Enforce subscriber cooldown and execution limits.
-- Recheck current subscription and marketing consent.
-- Recheck suppression records before campaign creation.
-- Recheck consent again before provider submission.
-- Pause and archive prevent new execution claims.
-- Existing campaigns require separate lifecycle handling.
-- Create campaigns using the existing campaign service.
-- Each execution creates at most one logical campaign.
-- Create campaign and execution linkage transactionally.
-- Automation workers never send emails directly.
-- Use the existing newsletter campaign delivery queue.
-- Respect delivery retry and idempotency requirements.
-- Recover expired leases using fenced worker claims.
-- Preserve completed execution history.
-- Prevent overlapping welcome messages.
-- Do not replace the existing transactional welcome service.
-- Do not include sensitive wellness or health attributes
-- in marketing audience segmentation.
-- Restrict administrator access and audit lifecycle changes.
-- Apply authorized retention and erasure policies.
--
-- =========================================================
