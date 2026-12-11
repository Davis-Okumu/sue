CREATE TABLE IF NOT EXISTS website_settings (
    section_key VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    settings_json JSON NOT NULL,

    revision INT UNSIGNED NOT NULL DEFAULT 1,

    updated_by_admin_id BIGINT UNSIGNED NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    updated_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (section_key),

    KEY idx_website_settings_admin (
        updated_by_admin_id
    ),

    CONSTRAINT fk_website_settings_admin
        FOREIGN KEY (updated_by_admin_id)
        REFERENCES admin_users(id)
        ON DELETE SET NULL,

    CONSTRAINT chk_website_settings_revision
        CHECK (revision >= 1),

    CONSTRAINT chk_website_settings_json
        CHECK (JSON_TYPE(settings_json) = 'OBJECT')
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS website_settings_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    section_key VARCHAR(64)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,

    previous_revision INT UNSIGNED NOT NULL,

    revision INT UNSIGNED NOT NULL,

    previous_settings_json JSON NULL,

    settings_json JSON NOT NULL,

    changed_by_admin_id BIGINT UNSIGNED NULL,

    change_reason VARCHAR(500) NOT NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    UNIQUE KEY uq_website_settings_history_revision (
        section_key,
        revision
    ),

    KEY idx_website_settings_history_created (
        created_at,
        id
    ),

    KEY idx_website_settings_history_admin (
        changed_by_admin_id
    ),

    CONSTRAINT fk_website_settings_history_section
        FOREIGN KEY (section_key)
        REFERENCES website_settings(section_key)
        ON DELETE RESTRICT,

    CONSTRAINT fk_website_settings_history_admin
        FOREIGN KEY (changed_by_admin_id)
        REFERENCES admin_users(id)
        ON DELETE SET NULL,

    CONSTRAINT chk_website_settings_history_revision
        CHECK (revision = previous_revision + 1),

    CONSTRAINT chk_website_settings_history_json
        CHECK (JSON_TYPE(settings_json) = 'OBJECT')
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
