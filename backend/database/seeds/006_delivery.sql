INSERT INTO delivery_methods
    (
        name,
        code,
        description,
        price,
        currency,
        is_pickup,
        is_active,
        sort_order
    )
VALUES
    (
        'Standard Delivery',
        'standard',
        'Standard delivery option.',
        0.00,
        'KES',
        FALSE,
        FALSE,
        1
    ),
    (
        'Express Delivery',
        'express',
        'Express delivery option.',
        0.00,
        'KES',
        FALSE,
        FALSE,
        2
    ),
    (
        'Pickup',
        'pickup',
        'Collection from a designated pickup location.',
        0.00,
        'KES',
        TRUE,
        FALSE,
        3
    )
ON DUPLICATE KEY UPDATE
    code = delivery_methods.code;
