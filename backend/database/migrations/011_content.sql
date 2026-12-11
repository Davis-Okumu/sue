CREATE TABLE IF NOT EXISTS website_pages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    page_key VARCHAR(100) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    content JSON NULL,
    seo_title VARCHAR(255) NULL,
    seo_description VARCHAR(500) NULL,
    og_image VARCHAR(1000) NULL,
    version VARCHAR(50) NULL,
    effective_date DATE NULL,
    status ENUM('draft', 'published')
        NOT NULL DEFAULT 'draft',
    published_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
