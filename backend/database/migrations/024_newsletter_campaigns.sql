-- =========================================================
-- SUE - Books, Wellness & Growth
-- =========================================================
-- Migration: 024_newsletter_campaigns.sql
-- Module: Newsletter / Email Marketing
-- Database: MySQL 8.0.16+
--
-- Dependencies:
--   021_admin_auth.sql
--   022_newsletter_templates.sql
--   023_newsletter_segments.sql
--
-- Purpose:
--   Campaign identity and configuration.
--   Immediate and scheduled campaign delivery.
--   Versioned campaign content and audience snapshots.
--   Campaign approval and lifecycle history.
--   Optimistic concurrency control.
--   Future recipient preparation and delivery integration.
--
-- No existing tables are modified.
-- No campaigns are inserted.
-- No emails are sent.
-- =========================================================


-- =========================================================
-- 1. NEWSLETTER CAMPAIGNS
-- =========================================================

CREATE TABLE newsletter_campaigns (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    campaign_key CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    name VARCHAR(150) NOT NULL,

    description VARCHAR(1000) NULL,

    campaign_type ENUM(
        'regular',
        'automated'
    ) NOT NULL DEFAULT 'regular',

    status ENUM(
        'draft',
        'approved',
        'scheduled',
        'queued',
        'sending',
        'completed',
        'failed',
        'cancelled'
    ) NOT NULL DEFAULT 'draft',

    revision INT UNSIGNED NOT NULL DEFAULT 1,

    template_id BIGINT UNSIGNED NULL,

    template_version_id BIGINT UNSIGNED NULL,

    subject VARCHAR(255) NOT NULL DEFAULT '',

    preview_text VARCHAR(255) NULL,

    content_json JSON NULL,

    design_json JSON NULL,

    content_schema_version SMALLINT UNSIGNED
        NOT NULL DEFAULT 1,

    sender_name VARCHAR(150) NULL,

    sender_email VARCHAR(254) NULL,

    reply_to_email VARCHAR(254) NULL,

    audience_type ENUM(
        'all_eligible',
        'segment'
    ) NOT NULL DEFAULT 'all_eligible',

    segment_id BIGINT UNSIGNED NULL,

    delivery_mode ENUM(
        'immediate',
        'scheduled'
    ) NOT NULL DEFAULT 'immediate',

    scheduled_at DATETIME NULL,

    schedule_timezone VARCHAR(64) NULL,

    approved_at DATETIME NULL,

    queued_at DATETIME NULL,

    sending_started_at DATETIME NULL,

    completed_at DATETIME NULL,

    failed_at DATETIME NULL,

    cancelled_at DATETIME NULL,

    failure_code VARCHAR(100) NULL,

    cancellation_reason VARCHAR(1000) NULL,

    created_by_admin_id BIGINT UNSIGNED NULL,

    updated_by_admin_id BIGINT UNSIGNED NULL,

    approved_by_admin_id BIGINT UNSIGNED NULL,

    cancelled_by_admin_id BIGINT UNSIGNED NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_campaigns_key (
        campaign_key
    ),

    KEY idx_newsletter_campaigns_status (
        status,
        updated_at,
        id
    ),

    KEY idx_newsletter_campaigns_schedule (
        status,
        scheduled_at,
        id
    ),

    KEY idx_newsletter_campaigns_type (
        campaign_type,
        status,
        id
    ),

    KEY idx_newsletter_campaigns_template (
        template_id,
        template_version_id
    ),

    KEY idx_newsletter_campaigns_segment (
        segment_id,
        status,
        id
    ),

    KEY idx_newsletter_campaigns_created_by (
        created_by_admin_id
    ),

    KEY idx_newsletter_campaigns_updated_by (
        updated_by_admin_id
    ),

    KEY idx_newsletter_campaigns_approved_by (
        approved_by_admin_id
    ),

    KEY idx_newsletter_campaigns_cancelled_by (
        cancelled_by_admin_id
    ),

    CONSTRAINT fk_newsletter_campaigns_template_version
        FOREIGN KEY (
            template_id,
            template_version_id
        )
        REFERENCES newsletter_template_versions (
            template_id,
            id
        ),

    CONSTRAINT fk_newsletter_campaigns_segment
        FOREIGN KEY (segment_id)
        REFERENCES newsletter_segments (id),

    CONSTRAINT fk_newsletter_campaigns_created_by
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_campaigns_updated_by
        FOREIGN KEY (updated_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_campaigns_approved_by
        FOREIGN KEY (approved_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_newsletter_campaigns_cancelled_by
        FOREIGN KEY (cancelled_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_newsletter_campaigns_name
        CHECK (
            CHAR_LENGTH(TRIM(name)) > 0
        ),

    CONSTRAINT chk_newsletter_campaigns_revision
        CHECK (
            revision >= 1
        ),

    CONSTRAINT chk_newsletter_campaigns_schema
        CHECK (
            content_schema_version >= 1
        ),

    CONSTRAINT chk_newsletter_campaigns_template_pair
        CHECK (
            (
                template_id IS NULL
                AND template_version_id IS NULL
            )
            OR
            (
                template_id IS NOT NULL
                AND template_version_id IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_content_json
        CHECK (
            content_json IS NULL
            OR JSON_TYPE(content_json) = 'OBJECT'
        ),

    CONSTRAINT chk_newsletter_campaigns_design_json
        CHECK (
            design_json IS NULL
            OR JSON_TYPE(design_json) = 'OBJECT'
        ),

    CONSTRAINT chk_newsletter_campaigns_audience
        CHECK (
            (
                audience_type = 'all_eligible'
                AND segment_id IS NULL
            )
            OR
            (
                audience_type = 'segment'
                AND segment_id IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_schedule
        CHECK (
            (
                delivery_mode = 'immediate'
                AND scheduled_at IS NULL
                AND schedule_timezone IS NULL
            )
            OR
            (
                delivery_mode = 'scheduled'
                AND (
                    (
                        scheduled_at IS NULL
                        AND schedule_timezone IS NULL
                        AND status IN ('draft', 'cancelled')
                    )
                    OR
                    (
                        scheduled_at IS NOT NULL
                        AND schedule_timezone IS NOT NULL
                        AND CHAR_LENGTH(
                            TRIM(schedule_timezone)
                        ) > 0
                    )
                )
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_scheduled_state
        CHECK (
            status <> 'scheduled'
            OR (
                delivery_mode = 'scheduled'
                AND scheduled_at IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_approval
        CHECK (
            (
                status = 'draft'
                AND approved_at IS NULL
            )
            OR status = 'cancelled'
            OR (
                status IN (
                    'approved',
                    'scheduled',
                    'queued',
                    'sending',
                    'completed',
                    'failed'
                )
                AND approved_at IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_approved_content
        CHECK (
            approved_at IS NULL
            OR (
                CHAR_LENGTH(TRIM(subject)) > 0
                AND sender_name IS NOT NULL
                AND CHAR_LENGTH(TRIM(sender_name)) > 0
                AND sender_email IS NOT NULL
                AND CHAR_LENGTH(TRIM(sender_email)) > 0
                AND (
                    template_version_id IS NOT NULL
                    OR content_json IS NOT NULL
                )
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_queue
        CHECK (
            (
                queued_at IS NULL
                OR (
                    approved_at IS NOT NULL
                    AND queued_at >= approved_at
                )
            )
            AND (
                status NOT IN (
                    'queued',
                    'sending',
                    'completed'
                )
                OR queued_at IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_sending
        CHECK (
            (
                sending_started_at IS NULL
                OR (
                    queued_at IS NOT NULL
                    AND sending_started_at >= queued_at
                )
            )
            AND (
                status NOT IN ('sending', 'completed')
                OR sending_started_at IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_completed
        CHECK (
            (
                status = 'completed'
                AND completed_at IS NOT NULL
                AND sending_started_at IS NOT NULL
                AND completed_at >= sending_started_at
            )
            OR
            (
                status <> 'completed'
                AND completed_at IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_failed
        CHECK (
            (
                status = 'failed'
                AND failed_at IS NOT NULL
                AND approved_at IS NOT NULL
                AND failed_at >= approved_at
                AND failure_code IS NOT NULL
                AND CHAR_LENGTH(TRIM(failure_code)) > 0
            )
            OR
            (
                status <> 'failed'
                AND failed_at IS NULL
                AND failure_code IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_cancelled
        CHECK (
            (
                status = 'cancelled'
                AND cancelled_at IS NOT NULL
                AND cancellation_reason IS NOT NULL
                AND CHAR_LENGTH(
                    TRIM(cancellation_reason)
                ) > 0
            )
            OR
            (
                status <> 'cancelled'
                AND cancelled_at IS NULL
                AND cancellation_reason IS NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaigns_terminal_order
        CHECK (
            (
                failed_at IS NULL
                OR sending_started_at IS NULL
                OR failed_at >= sending_started_at
            )
            AND (
                cancelled_at IS NULL
                OR sending_started_at IS NULL
                OR cancelled_at >= sending_started_at
            )
            AND (
                cancelled_at IS NULL
                OR approved_at IS NULL
                OR cancelled_at >= approved_at
            )
            AND (
                failed_at IS NULL
                OR queued_at IS NULL
                OR failed_at >= queued_at
            )
            AND (
                cancelled_at IS NULL
                OR queued_at IS NULL
                OR cancelled_at >= queued_at
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 2. IMMUTABLE CAMPAIGN SNAPSHOTS
-- =========================================================

CREATE TABLE newsletter_campaign_snapshots (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    campaign_id BIGINT UNSIGNED NOT NULL,

    campaign_revision INT UNSIGNED NOT NULL,

    snapshot_key CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    subject VARCHAR(255) NOT NULL,

    preview_text VARCHAR(255) NULL,

    content_json JSON NOT NULL,

    design_json JSON NULL,

    html_content MEDIUMTEXT NOT NULL,

    text_content MEDIUMTEXT NOT NULL,

    content_schema_version SMALLINT UNSIGNED
        NOT NULL DEFAULT 1,

    renderer_version VARCHAR(50)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    content_hash CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    sender_name VARCHAR(150) NOT NULL,

    sender_email VARCHAR(254) NOT NULL,

    reply_to_email VARCHAR(254) NULL,

    template_id BIGINT UNSIGNED NULL,

    template_version_id BIGINT UNSIGNED NULL,

    audience_type ENUM(
        'all_eligible',
        'segment'
    ) NOT NULL,

    segment_id BIGINT UNSIGNED NULL,

    segment_revision INT UNSIGNED NULL,

    audience_definition_json JSON NOT NULL,

    audience_schema_version SMALLINT UNSIGNED
        NOT NULL DEFAULT 1,

    audience_hash CHAR(64)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    eligibility_policy_version VARCHAR(50) NOT NULL,

    estimated_recipient_count BIGINT UNSIGNED NULL,

    created_by_admin_id BIGINT UNSIGNED NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_campaign_snapshot_key (
        snapshot_key
    ),

    UNIQUE KEY uq_newsletter_campaign_snapshot_once (
        campaign_id
    ),

    UNIQUE KEY uq_newsletter_campaign_snapshot_identity (
        campaign_id,
        id
    ),

    KEY idx_newsletter_campaign_snapshot_template (
        template_id,
        template_version_id
    ),

    KEY idx_newsletter_campaign_snapshot_segment (
        segment_id
    ),

    KEY idx_newsletter_campaign_snapshot_admin (
        created_by_admin_id
    ),

    CONSTRAINT fk_newsletter_campaign_snapshot_campaign
        FOREIGN KEY (campaign_id)
        REFERENCES newsletter_campaigns (id),

    CONSTRAINT fk_newsletter_campaign_snapshot_template
        FOREIGN KEY (
            template_id,
            template_version_id
        )
        REFERENCES newsletter_template_versions (
            template_id,
            id
        ),

    CONSTRAINT fk_newsletter_campaign_snapshot_segment
        FOREIGN KEY (segment_id)
        REFERENCES newsletter_segments (id),

    CONSTRAINT fk_newsletter_campaign_snapshot_admin
        FOREIGN KEY (created_by_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_newsletter_campaign_snapshot_revision
        CHECK (
            campaign_revision >= 1
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_schema
        CHECK (
            content_schema_version >= 1
            AND audience_schema_version >= 1
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_content
        CHECK (
            JSON_TYPE(content_json) = 'OBJECT'
            AND (
                design_json IS NULL
                OR JSON_TYPE(design_json) = 'OBJECT'
            )
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_rendered
        CHECK (
            CHAR_LENGTH(TRIM(subject)) > 0
            AND CHAR_LENGTH(TRIM(html_content)) > 0
            AND CHAR_LENGTH(TRIM(text_content)) > 0
            AND CHAR_LENGTH(TRIM(renderer_version)) > 0
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_hashes
        CHECK (
            CHAR_LENGTH(content_hash) = 64
            AND CHAR_LENGTH(audience_hash) = 64
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_sender
        CHECK (
            CHAR_LENGTH(TRIM(sender_name)) > 0
            AND CHAR_LENGTH(TRIM(sender_email)) > 0
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_template
        CHECK (
            (
                template_id IS NULL
                AND template_version_id IS NULL
            )
            OR
            (
                template_id IS NOT NULL
                AND template_version_id IS NOT NULL
            )
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_audience
        CHECK (
            (
                audience_type = 'all_eligible'
                AND segment_id IS NULL
                AND segment_revision IS NULL
            )
            OR
            (
                audience_type = 'segment'
                AND segment_id IS NOT NULL
                AND segment_revision IS NOT NULL
                AND segment_revision >= 1
            )
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_rules
        CHECK (
            JSON_TYPE(audience_definition_json) = 'OBJECT'
        ),

    CONSTRAINT chk_newsletter_campaign_snapshot_policy
        CHECK (
            CHAR_LENGTH(
                TRIM(eligibility_policy_version)
            ) > 0
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 3. CAMPAIGN STATUS HISTORY
-- =========================================================

CREATE TABLE newsletter_campaign_status_history (

    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    campaign_id BIGINT UNSIGNED NOT NULL,

    campaign_revision INT UNSIGNED NOT NULL,

    previous_status ENUM(
        'draft',
        'approved',
        'scheduled',
        'queued',
        'sending',
        'completed',
        'failed',
        'cancelled'
    ) NULL,

    new_status ENUM(
        'draft',
        'approved',
        'scheduled',
        'queued',
        'sending',
        'completed',
        'failed',
        'cancelled'
    ) NOT NULL,

    actor_type ENUM(
        'admin',
        'system'
    ) NOT NULL,

    actor_admin_id BIGINT UNSIGNED NULL,

    reason_code VARCHAR(100) NULL,

    reason VARCHAR(1000) NULL,

    metadata_json JSON NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_newsletter_campaign_history_revision (
        campaign_id,
        campaign_revision
    ),

    KEY idx_newsletter_campaign_history_date (
        campaign_id,
        created_at,
        id
    ),

    KEY idx_newsletter_campaign_history_status (
        new_status,
        created_at,
        id
    ),

    KEY idx_newsletter_campaign_history_admin (
        actor_admin_id
    ),

    CONSTRAINT fk_newsletter_campaign_history_campaign
        FOREIGN KEY (campaign_id)
        REFERENCES newsletter_campaigns (id),

    CONSTRAINT fk_newsletter_campaign_history_admin
        FOREIGN KEY (actor_admin_id)
        REFERENCES admin_users (id)
        ON DELETE SET NULL,

    CONSTRAINT chk_newsletter_campaign_history_revision
        CHECK (
            campaign_revision >= 1
        ),

    CONSTRAINT chk_newsletter_campaign_history_transition
        CHECK (
            (
                previous_status IS NULL
                AND new_status = 'draft'
                AND campaign_revision = 1
            )
            OR
            (
                previous_status IS NOT NULL
                AND campaign_revision > 1
                AND previous_status <> new_status
                AND (
                    (
                        previous_status = 'draft'
                        AND new_status IN (
                            'approved',
                            'cancelled'
                        )
                    )
                    OR
                    (
                        previous_status = 'approved'
                        AND new_status IN (
                            'scheduled',
                            'queued',
                            'failed',
                            'cancelled'
                        )
                    )
                    OR
                    (
                        previous_status = 'scheduled'
                        AND new_status IN (
                            'queued',
                            'failed',
                            'cancelled'
                        )
                    )
                    OR
                    (
                        previous_status = 'queued'
                        AND new_status IN (
                            'sending',
                            'failed',
                            'cancelled'
                        )
                    )
                    OR
                    (
                        previous_status = 'sending'
                        AND new_status IN (
                            'completed',
                            'failed',
                            'cancelled'
                        )
                    )
                )
            )
        ),

    CONSTRAINT chk_newsletter_campaign_history_metadata
        CHECK (
            metadata_json IS NULL
            OR JSON_TYPE(metadata_json) = 'OBJECT'
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- =========================================================
-- 4. CAMPAIGN APPLICATION SERVICE CONTRACT
-- =========================================================
--
-- Campaign creation:
--   Generate a server-side UUID campaign_key.
--   Create the campaign in draft status.
--   Insert the initial status history transactionally.
--
-- Draft editing:
--   Require the expected revision.
--   Increment revision for every successful change.
--   Only drafts may modify content and audience settings.
--
-- Template selection:
--   Require a published template version for new selection.
--   Reject archived templates for new campaigns.
--   Copy selected content into the campaign editor.
--   Preserve historical template references.
--
-- Content:
--   Permit custom content without a reusable template.
--   Validate structured editor blocks.
--   Render HTML and plain-text content server-side.
--   Sanitize HTML and reject unsafe links.
--   Validate sender identity against approved configuration.
--
-- Approval:
--   Lock the campaign row transactionally.
--   Verify the expected campaign revision.
--   Validate content, sender and audience configuration.
--   Require an active segment when a segment is selected.
--   Freeze one immutable snapshot per campaign.
--   Store the resulting approved campaign revision.
--   Calculate canonical content and audience SHA256 hashes.
--   Write approval and status history in one transaction.
--
-- Approved campaign content must not be edited.
-- To change approved content, cancel and clone the campaign.
--
-- Snapshot immutability:
--   Never update or delete approved snapshot content.
--   The unique campaign_id prevents a second snapshot.
--   Cross-table snapshot consistency is enforced by service.
--
-- Audience snapshot:
--   Freeze the selected segment identity and revision.
--   Freeze dynamic filtering rules at approval.
--   Static membership requires a frozen recipient set
--   prepared in the approval transaction by the future
--   recipient preparation service.
--   Do not store bulk email address lists in snapshot JSON.
--   Do not store subscriber tokens in snapshots.
--
-- Consent:
--   Segment membership is not marketing consent.
--   Apply mandatory eligibility during recipient preparation.
--   Recheck current consent before each delivery attempt.
--   Recheck current subscription status and suppression.
--   Never send to unsubscribed or suppressed subscribers.
--
-- Scheduling:
--   Store scheduled_at in UTC.
--   Validate schedule_timezone as an IANA timezone.
--   Reject past schedules when approving a campaign.
--   Use a transactional conditional update to claim work.
--   Scheduled campaigns cannot be queued before due time.
--
-- Queueing:
--   Require an approved immutable snapshot.
--   Require recipient preparation to be complete.
--   Require at least one eligible recipient.
--   Deduplicate recipients by campaign and subscriber.
--   Use durable provider idempotency where supported.
--   Do not blindly retry ambiguous provider outcomes.
--
-- Sending:
--   Only the background worker may enter sending status.
--   Use the immutable snapshot for recipient rendering.
--   Generate valid recipient-specific unsubscribe links.
--   Recheck consent immediately before provider submission.
--
-- Completion:
--   Completed means recipient processing has finished.
--   It does not mean every recipient received an email.
--   Delivery and engagement metrics belong to recipient
--   and event tables introduced by later migrations.
--
-- Cancellation:
--   Cancel queued work that has not been submitted.
--   Prevent future recipient claims.
--   In-flight provider submissions may still complete.
--   Already accepted emails cannot be recalled.
--
-- Failure:
--   Record a safe internal failure code.
--   Do not store provider credentials or raw secrets.
--   Reconcile ambiguous delivery outcomes before recovery.
--
-- Terminal states:
--   Completed, failed and cancelled are terminal.
--   Do not reopen a terminal campaign.
--   Create a new campaign when another send is required.
--
-- Status history:
--   Increment campaign revision for every transition.
--   Record the new revision in the history row.
--   Insert history in the same transaction as the update.
--   Preserve history as append-only application data.
--   Do not store recipient personal data in metadata.
--
-- Automated campaigns:
--   Each automation execution creates its own campaign.
--   Automation definitions are introduced separately.
--
-- All cross-table lifecycle rules, authorization,
-- immutability, consent checks and delivery idempotency
-- require the subsequent application services.
--
-- =========================================================
-- END OF MIGRATION
-- =========================================================
