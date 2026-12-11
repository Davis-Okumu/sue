CREATE TABLE IF NOT EXISTS admin_account_security_lock (
    id TINYINT UNSIGNED NOT NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

INSERT INTO admin_account_security_lock (id)
VALUES (1)
ON DUPLICATE KEY UPDATE id = 1;

CREATE TABLE IF NOT EXISTS admin_account_activity (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    actor_admin_id BIGINT UNSIGNED NOT NULL,
    target_admin_id BIGINT UNSIGNED NULL,
    event_type VARCHAR(64) NOT NULL,
    event_details JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    KEY idx_account_activity_actor (actor_admin_id, id),
    KEY idx_account_activity_target (target_admin_id, id),
    KEY idx_account_activity_type (event_type, id),
    KEY idx_account_activity_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
