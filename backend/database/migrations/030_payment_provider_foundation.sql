-- Provider attempts are separate from settlement; existing payments remain test-only.
-- No existing payment rows or constraints are changed.
CREATE TABLE IF NOT EXISTS payment_provider_attempts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    payment_id BIGINT UNSIGNED NOT NULL,
    provider ENUM('daraja', 'paystack') NOT NULL,
    method ENUM('mpesa', 'card') NOT NULL,
    execution_mode ENUM('test', 'live') NOT NULL DEFAULT 'test',
    local_reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    idempotency_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL,
    state ENUM('prepared', 'submitted', 'indeterminate', 'confirmed', 'failed', 'cancelled')
        NOT NULL DEFAULT 'prepared',
    provider_reference VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
        ON UPDATE CURRENT_TIMESTAMP(6),
    UNIQUE KEY uq_provider_attempt_local_ref (local_reference),
    UNIQUE KEY uq_provider_attempt_idem (payment_id, idempotency_hash),
    UNIQUE KEY uq_provider_attempt_remote (provider, execution_mode, provider_reference),
    KEY idx_provider_attempt_state (state, updated_at),
    CONSTRAINT fk_provider_attempt_payment FOREIGN KEY (payment_id)
        REFERENCES payments(id) ON DELETE RESTRICT,
    CONSTRAINT chk_provider_attempt_amount CHECK (amount > 0),
    CONSTRAINT chk_provider_attempt_method CHECK (
        (provider = 'daraja' AND method = 'mpesa') OR
        (provider = 'paystack' AND method = 'card')
    ),
    CONSTRAINT chk_provider_attempt_test CHECK (execution_mode = 'test')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
