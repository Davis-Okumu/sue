CREATE TABLE IF NOT EXISTS book_categories (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    description TEXT NULL,
    image_url VARCHAR(1000) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


CREATE TABLE IF NOT EXISTS books (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_id BIGINT UNSIGNED NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    author VARCHAR(255) NOT NULL,
    isbn VARCHAR(20) NULL UNIQUE,
    short_description VARCHAR(1000) NULL,
    description TEXT NULL,
    price DECIMAL(12,2) NOT NULL,
    compare_at_price DECIMAL(12,2) NULL,
    currency CHAR(3) NOT NULL DEFAULT 'KES',
    stock_quantity INT UNSIGNED NOT NULL DEFAULT 0,
    cover_image VARCHAR(1000) NULL,
    images JSON NULL,
    publisher VARCHAR(255) NULL,
    publication_date DATE NULL,
    page_count INT UNSIGNED NULL,
    language VARCHAR(80) NOT NULL DEFAULT 'English',
    format VARCHAR(80) NULL,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    status ENUM('draft', 'published', 'archived')
        NOT NULL DEFAULT 'draft',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CHECK (price >= 0),
    CHECK (compare_at_price IS NULL OR compare_at_price >= 0),

    INDEX idx_books_category (category_id),
    INDEX idx_books_status (status, is_featured),
    INDEX idx_books_price (price),

    FOREIGN KEY (category_id)
        REFERENCES book_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
