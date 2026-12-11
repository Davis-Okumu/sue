-- ==========================================================
-- SUE - Inventory Reservations and Movement History
-- Migration: 020_inventory.sql
-- ==========================================================


-- ==========================================================
-- 1. INVENTORY RESERVATIONS
-- ==========================================================

CREATE TABLE IF NOT EXISTS inventory_reservations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    order_id BIGINT UNSIGNED NOT NULL,

    book_id BIGINT UNSIGNED NOT NULL,

    quantity INT UNSIGNED NOT NULL,

    status ENUM(
        'reserved',
        'committed',
        'released'
    ) NOT NULL DEFAULT 'reserved',

    expires_at DATETIME NOT NULL,

    reserved_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    committed_at DATETIME NULL,

    released_at DATETIME NULL,

    release_reason ENUM(
        'order_expired',
        'order_cancelled',
        'payment_failed',
        'administrative'
    ) NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    updated_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_inventory_reservation_order_book (
        order_id,
        book_id
    ),

    INDEX idx_inventory_reservation_expiry (
        status,
        expires_at,
        id
    ),

    INDEX idx_inventory_reservation_book (
        book_id,
        status
    ),

    INDEX idx_inventory_reservation_order (
        order_id,
        status
    ),

    CONSTRAINT fk_inventory_reservation_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_inventory_reservation_book
        FOREIGN KEY (book_id)
        REFERENCES books(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_inventory_reservation_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_inventory_reservation_expiry
        CHECK (expires_at > reserved_at),

    CONSTRAINT chk_inventory_reservation_state
        CHECK (
            (
                status = 'reserved'
                AND committed_at IS NULL
                AND released_at IS NULL
                AND release_reason IS NULL
            )
            OR
            (
                status = 'committed'
                AND committed_at IS NOT NULL
                AND released_at IS NULL
                AND release_reason IS NULL
            )
            OR
            (
                status = 'released'
                AND committed_at IS NULL
                AND released_at IS NOT NULL
                AND release_reason IS NOT NULL
            )
        ),

    CONSTRAINT chk_inventory_reservation_commit_time
        CHECK (
            committed_at IS NULL
            OR committed_at >= reserved_at
        ),

    CONSTRAINT chk_inventory_reservation_release_time
        CHECK (
            released_at IS NULL
            OR released_at >= reserved_at
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;


-- ==========================================================
-- 2. INVENTORY MOVEMENT HISTORY
-- ==========================================================

CREATE TABLE IF NOT EXISTS inventory_movements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    book_id BIGINT UNSIGNED NOT NULL,

    order_id BIGINT UNSIGNED NULL,

    reservation_id BIGINT UNSIGNED NULL,

    movement_type ENUM(
        'reservation',
        'reservation_commit',
        'reservation_release',
        'restock',
        'sale_return',
        'adjustment_increase',
        'adjustment_decrease',
        'damage',
        'loss'
    ) NOT NULL,

    quantity INT UNSIGNED NOT NULL,

    quantity_delta BIGINT NOT NULL,

    stock_before INT UNSIGNED NOT NULL,

    stock_after INT UNSIGNED NOT NULL,

    source ENUM(
        'checkout',
        'payment',
        'customer',
        'administrator',
        'background_job',
        'system'
    ) NOT NULL,

    reference VARCHAR(150) NULL,

    reason VARCHAR(500) NULL,

    idempotency_key VARCHAR(128)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,

    created_at DATETIME NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_inventory_movement_idempotency (
        idempotency_key
    ),

    UNIQUE KEY uq_inventory_reservation_movement (
        reservation_id,
        movement_type
    ),

    INDEX idx_inventory_movement_book (
        book_id,
        created_at,
        id
    ),

    INDEX idx_inventory_movement_order (
        order_id,
        created_at
    ),

    INDEX idx_inventory_movement_type (
        movement_type,
        created_at
    ),

    INDEX idx_inventory_movement_created (
        created_at,
        id
    ),

    CONSTRAINT fk_inventory_movement_book
        FOREIGN KEY (book_id)
        REFERENCES books(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_inventory_movement_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_inventory_movement_reservation
        FOREIGN KEY (reservation_id)
        REFERENCES inventory_reservations(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_inventory_movement_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_inventory_movement_balance
        CHECK (
            CAST(stock_before AS SIGNED)
            + quantity_delta
            = CAST(stock_after AS SIGNED)
        ),

    CONSTRAINT chk_inventory_movement_direction
        CHECK (
            (
                movement_type IN (
                    'reservation',
                    'adjustment_decrease',
                    'damage',
                    'loss'
                )
                AND quantity_delta = -CAST(quantity AS SIGNED)
            )
            OR
            (
                movement_type IN (
                    'reservation_release',
                    'restock',
                    'sale_return',
                    'adjustment_increase'
                )
                AND quantity_delta = CAST(quantity AS SIGNED)
            )
            OR
            (
                movement_type = 'reservation_commit'
                AND quantity_delta = 0
            )
        ),

    CONSTRAINT chk_inventory_movement_reservation
        CHECK (
            (
                movement_type IN (
                    'reservation',
                    'reservation_commit',
                    'reservation_release'
                )
                AND reservation_id IS NOT NULL
                AND order_id IS NOT NULL
            )
            OR
            (
                movement_type NOT IN (
                    'reservation',
                    'reservation_commit',
                    'reservation_release'
                )
                AND reservation_id IS NULL
            )
        )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
