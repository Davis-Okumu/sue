CREATE TABLE IF NOT EXISTS orders (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(50) NOT NULL UNIQUE,
    customer_id BIGINT UNSIGNED NULL,
    cart_id BIGINT UNSIGNED NULL UNIQUE,
    delivery_method_id BIGINT UNSIGNED NULL,
    coupon_id BIGINT UNSIGNED NULL,

    customer_name VARCHAR(255) NOT NULL,
    customer_email VARCHAR(254) NOT NULL,
    customer_phone VARCHAR(30) NULL,

    delivery_address VARCHAR(500) NULL,
    delivery_city VARCHAR(150) NULL,
    delivery_county VARCHAR(150) NULL,
    delivery_country CHAR(2) NOT NULL DEFAULT 'KE',
    delivery_notes VARCHAR(1000) NULL,

    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    delivery_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'KES',

    status ENUM(
        'pending_payment',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded'
    ) NOT NULL DEFAULT 'pending_payment',

    payment_status ENUM(
        'unpaid',
        'pending',
        'paid',
        'failed',
        'refunded'
    ) NOT NULL DEFAULT 'unpaid',

    tracking_number VARCHAR(150) NULL,
    tracking_url VARCHAR(1000) NULL,
    customer_notes TEXT NULL,
    expires_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (subtotal >= 0),
    CHECK (discount_amount >= 0),
    CHECK (delivery_amount >= 0),
    CHECK (total_amount >= 0),

    INDEX idx_orders_customer (customer_id, created_at),
    INDEX idx_orders_status (status, created_at),

    FOREIGN KEY (customer_id)
        REFERENCES customers(id) ON DELETE SET NULL,

    FOREIGN KEY (cart_id)
        REFERENCES carts(id) ON DELETE SET NULL,

    FOREIGN KEY (delivery_method_id)
        REFERENCES delivery_methods(id) ON DELETE SET NULL,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS order_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id BIGINT UNSIGNED NOT NULL,
    book_id BIGINT UNSIGNED NULL,
    book_title VARCHAR(255) NOT NULL,
    book_author VARCHAR(255) NULL,
    book_image VARCHAR(1000) NULL,
    quantity INT UNSIGNED NOT NULL,
    unit_price DECIMAL(12,2) NOT NULL,
    total_price DECIMAL(12,2) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (quantity > 0),
    CHECK (unit_price >= 0),
    CHECK (total_price >= 0),

    FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE,

    FOREIGN KEY (book_id)
        REFERENCES books(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
