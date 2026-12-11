CREATE TABLE IF NOT EXISTS payments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payment_reference VARCHAR(100) NOT NULL UNIQUE,
    order_id BIGINT UNSIGNED NULL,
    program_registration_id BIGINT UNSIGNED NULL,
    method VARCHAR(50) NOT NULL DEFAULT 'sandbox',
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    status ENUM(
        'pending',
        'completed',
        'failed',
        'cancelled',
        'refunded'
    ) NOT NULL DEFAULT 'pending',
    is_test BOOLEAN NOT NULL DEFAULT TRUE,
    completed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (amount >= 0),
    CHECK (is_test = TRUE),
    CHECK (
        (order_id IS NOT NULL AND program_registration_id IS NULL)
        OR
        (order_id IS NULL AND program_registration_id IS NOT NULL)
    ),

    INDEX idx_payments_order (order_id),
    INDEX idx_payments_registration (program_registration_id),

    FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE RESTRICT,

    FOREIGN KEY (program_registration_id)
        REFERENCES program_registrations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
