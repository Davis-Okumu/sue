ALTER TABLE customers
    ADD COLUMN terms_accepted_at DATETIME NULL,
    ADD COLUMN privacy_accepted_at DATETIME NULL,
    ADD COLUMN terms_version VARCHAR(50) NULL,
    ADD COLUMN privacy_policy_version VARCHAR(50) NULL;

ALTER TABLE customer_preferences
    ADD COLUMN marketing_emails BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN marketing_sms BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN order_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN program_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN language VARCHAR(10) NOT NULL DEFAULT 'en',
    ADD COLUMN timezone VARCHAR(100) NOT NULL DEFAULT 'Africa/Nairobi',
    ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'KES';
