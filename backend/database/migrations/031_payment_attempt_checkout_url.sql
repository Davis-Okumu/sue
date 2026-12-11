-- Test checkout redirect recovery. No financial settlement or order mutation.
ALTER TABLE payment_provider_attempts
    ADD COLUMN checkout_url VARCHAR(2048) NULL;
