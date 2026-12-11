CREATE TABLE IF NOT EXISTS carts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NULL,
    guest_token_hash CHAR(64) NULL UNIQUE,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    coupon_code VARCHAR(50) NULL,
    delivery_method_id BIGINT UNSIGNED NULL,
    status ENUM('active', 'converted', 'abandoned')
        NOT NULL DEFAULT 'active',
    expires_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (
        (customer_id IS NOT NULL AND guest_token_hash IS NULL)
        OR
        (customer_id IS NULL AND guest_token_hash IS NOT NULL)
    ),

    INDEX idx_cart_customer (customer_id, status),
    INDEX idx_cart_expiry (expires_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS cart_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    cart_id BIGINT UNSIGNED NOT NULL,
    book_id BIGINT UNSIGNED NOT NULL,
    quantity INT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (quantity > 0),

    UNIQUE KEY uq_cart_book (cart_id, book_id),

    FOREIGN KEY (cart_id)
        REFERENCES carts(id) ON DELETE CASCADE,

    FOREIGN KEY (book_id)
        REFERENCES books(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
