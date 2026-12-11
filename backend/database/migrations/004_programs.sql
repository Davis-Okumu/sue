CREATE TABLE IF NOT EXISTS programs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    category VARCHAR(150) NULL,
    short_description VARCHAR(1000) NULL,
    description TEXT NULL,
    facilitator VARCHAR(255) NULL,
    image_url VARCHAR(1000) NULL,
    delivery_format ENUM('online', 'in_person', 'hybrid')
        NOT NULL DEFAULT 'online',
    location VARCHAR(255) NULL,
    duration_minutes INT UNSIGNED NULL,
    start_at DATETIME NULL,
    end_at DATETIME NULL,
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    capacity INT UNSIGNED NULL,
    registration_open BOOLEAN NOT NULL DEFAULT FALSE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    benefits JSON NULL,
    curriculum JSON NULL,
    status ENUM(
        'draft',
        'published',
        'coming_soon',
        'completed',
        'cancelled',
        'archived'
    ) NOT NULL DEFAULT 'draft',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (price >= 0),
    CHECK (end_at IS NULL OR start_at IS NULL OR end_at >= start_at),

    INDEX idx_programs_status (status, is_featured),
    INDEX idx_programs_start (start_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS program_registrations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    registration_number VARCHAR(50) NOT NULL UNIQUE,
    program_id BIGINT UNSIGNED NOT NULL,
    customer_id BIGINT UNSIGNED NOT NULL,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    status ENUM(
        'pending',
        'confirmed',
        'cancelled',
        'completed'
    ) NOT NULL DEFAULT 'pending',
    payment_status ENUM(
        'unpaid',
        'pending',
        'paid',
        'failed',
        'refunded'
    ) NOT NULL DEFAULT 'unpaid',
    registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (amount >= 0),

    UNIQUE KEY uq_program_customer (program_id, customer_id),

    INDEX idx_registration_customer (customer_id, status),

    FOREIGN KEY (program_id)
        REFERENCES programs(id) ON DELETE RESTRICT,

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
