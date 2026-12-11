CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    name VARCHAR(255) NULL,
    status ENUM('pending', 'subscribed', 'unsubscribed')
        NOT NULL DEFAULT 'pending',
    confirmation_token_hash CHAR(64) NULL UNIQUE,
    confirmation_expires_at DATETIME NULL,
    unsubscribe_token_hash CHAR(64) NULL UNIQUE,
    subscribed_at DATETIME NULL,
    unsubscribed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
