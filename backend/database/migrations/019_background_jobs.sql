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
