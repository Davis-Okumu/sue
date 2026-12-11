/* =========================================================
   SUE - Newsletter Token Security

   File:
   src/modules/newsletter/newsletter.token-security.js
========================================================= */

import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes,
    timingSafeEqual,
} from 'node:crypto';


/* =========================================================
   1. SECURITY CONSTANTS
========================================================= */

export const NEWSLETTER_TOKEN_SECURITY =
    Object.freeze({
        ALGORITHM: 'aes-256-gcm',
        KEY_BYTES: 32,
        IV_BYTES: 12,
        AUTH_TAG_BYTES: 16,
        TOKEN_BYTES: 32,
        TOKEN_LENGTH: 64,
        FORMAT_VERSION: 'v1',
    });


/* =========================================================
   2. PRIVATE ENCRYPTION STATE
========================================================= */

let securityState = Object.freeze({
    enabled: false,
    activeKeyId: null,
    keys: new Map(),
});


/* =========================================================
   3. VALIDATION
========================================================= */

function isValidToken(value) {
    return (
        typeof value === 'string'
        && /^[a-f0-9]{64}$/u.test(value)
    );
}


function normalizeKeyId(value) {
    if (
        typeof value !== 'string'
        || !/^[a-zA-Z0-9_-]{1,32}$/u.test(value)
    ) {
        throw new TypeError(
            'Invalid newsletter encryption key identifier.',
        );
    }

    return value;
}


function normalizeKey(value) {
    if (
        typeof value !== 'string'
        || !/^[a-fA-F0-9]{64}$/u.test(value)
    ) {
        throw new TypeError(
            'Newsletter encryption requires a 32-byte hexadecimal key.',
        );
    }

    return Buffer.from(value, 'hex');
}


function normalizeSubscriberId(value) {
    const id = String(value ?? '');

    if (
        !/^[1-9][0-9]{0,19}$/u.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new TypeError(
            'Invalid newsletter subscriber identifier.',
        );
    }

    return id;
}


function normalizeTokenHash(value) {
    if (!isValidToken(value)) {
        throw new TypeError(
            'Invalid newsletter token hash.',
        );
    }

    return value;
}


/* =========================================================
   4. AUTHENTICATED CONTEXT

   Bind encrypted tokens to their subscriber and hash.

   A ciphertext copied to another subscriber record
   must not decrypt successfully.
========================================================= */

function createAuthenticatedContext({
    subscriberId,
    tokenHash,
    keyId,
}) {
    return Buffer.from(
        JSON.stringify([
            'sue-newsletter-unsubscribe',
            NEWSLETTER_TOKEN_SECURITY.FORMAT_VERSION,
            normalizeSubscriberId(subscriberId),
            normalizeTokenHash(tokenHash),
            normalizeKeyId(keyId),
        ]),
        'utf8',
    );
}


/* =========================================================
   5. TOKEN HASHING
========================================================= */

export function hashRecoverableNewsletterToken(token) {
    if (!isValidToken(token)) {
        throw new TypeError(
            'Invalid newsletter unsubscribe token.',
        );
    }

    return createHash('sha256')
        .update(token, 'utf8')
        .digest('hex');
}


export function verifyRecoverableNewsletterToken(
    token,
    expectedHash,
) {
    if (
        !isValidToken(token)
        || !isValidToken(expectedHash)
    ) {
        return false;
    }

    const actualHash =
        hashRecoverableNewsletterToken(token);

    return timingSafeEqual(
        Buffer.from(actualHash, 'hex'),
        Buffer.from(expectedHash, 'hex'),
    );
}


/* =========================================================
   6. CONFIGURE ENCRYPTION

   Keys must be supplied by trusted startup configuration.

   Multiple keys permit controlled key rotation.
========================================================= */

export function configureNewsletterTokenSecurity(
    options = {},
) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new TypeError(
            'Invalid newsletter security configuration.',
        );
    }

    if (options.enabled !== true) {
        return shutdownNewsletterTokenSecurity();
    }

    const activeKeyId =
        normalizeKeyId(options.activeKeyId);

    if (
        !options.keys
        || typeof options.keys !== 'object'
        || Array.isArray(options.keys)
    ) {
        throw new TypeError(
            'Newsletter encryption keys are required.',
        );
    }

    const keys = new Map();

    try {
        for (
            const [keyId, keyValue]
            of Object.entries(options.keys)
        ) {
            keys.set(
                normalizeKeyId(keyId),
                normalizeKey(keyValue),
            );
        }

        if (!keys.has(activeKeyId)) {
            throw new TypeError(
                'Active newsletter encryption key is missing.',
            );
        }
    } catch (error) {
        for (const key of keys.values()) {
            key.fill(0);
        }

        throw error;
    }

    for (
        const previousKey
        of securityState.keys.values()
    ) {
        previousKey.fill(0);
    }

    securityState = Object.freeze({
        enabled: true,
        activeKeyId,
        keys,
    });

    return getNewsletterTokenSecurityStatus();
}


/* =========================================================
   7. SAFE SECURITY STATUS
========================================================= */

export function getNewsletterTokenSecurityStatus() {
    return {
        enabled: securityState.enabled,

        available:
            securityState.enabled
            && securityState.keys.has(
                securityState.activeKeyId,
            ),

        activeKeyId:
            securityState.activeKeyId,

        configuredKeyCount:
            securityState.keys.size,
    };
}


/* =========================================================
   8. ENCRYPT UNSUBSCRIBE TOKEN
========================================================= */

export function encryptNewsletterUnsubscribeToken({
    subscriberId,
    token,
    tokenHash,
}) {
    if (
        !getNewsletterTokenSecurityStatus().available
    ) {
        throw new Error(
            'Newsletter token encryption is unavailable.',
        );
    }

    if (
        !verifyRecoverableNewsletterToken(
            token,
            tokenHash,
        )
    ) {
        throw new TypeError(
            'Newsletter token hash mismatch.',
        );
    }

    const keyId =
        securityState.activeKeyId;

    const key =
        securityState.keys.get(keyId);

    const iv = randomBytes(
        NEWSLETTER_TOKEN_SECURITY.IV_BYTES,
    );

    const cipher = createCipheriv(
        NEWSLETTER_TOKEN_SECURITY.ALGORITHM,
        key,
        iv,
        {
            authTagLength:
                NEWSLETTER_TOKEN_SECURITY.AUTH_TAG_BYTES,
        },
    );

    cipher.setAAD(
        createAuthenticatedContext({
            subscriberId,
            tokenHash,
            keyId,
        }),
    );

    const plaintext =
        Buffer.from(token, 'hex');

    try {
        const ciphertext = Buffer.concat([
            cipher.update(plaintext),
            cipher.final(),
        ]);

        return Object.freeze({
            version:
                NEWSLETTER_TOKEN_SECURITY.FORMAT_VERSION,

            keyId,

            iv: iv.toString('hex'),

            authTag:
                cipher.getAuthTag().toString('hex'),

            ciphertext:
                ciphertext.toString('hex'),
        });
    } finally {
        plaintext.fill(0);
    }
}


/* =========================================================
   9. DECRYPT UNSUBSCRIBE TOKEN
========================================================= */

export function decryptNewsletterUnsubscribeToken({
    subscriberId,
    tokenHash,
    encrypted,
}) {
    if (
        securityState.enabled !== true
        || !encrypted
        || encrypted.version !==
            NEWSLETTER_TOKEN_SECURITY.FORMAT_VERSION
    ) {
        throw new Error(
            'Newsletter token recovery is unavailable.',
        );
    }

    const keyId =
        normalizeKeyId(encrypted.keyId);

    const key =
        securityState.keys.get(keyId);

    if (!key) {
        throw new Error(
            'Newsletter recovery key is unavailable.',
        );
    }

    if (
        typeof encrypted.iv !== 'string'
        || !/^[a-f0-9]{24}$/u.test(encrypted.iv)
        || typeof encrypted.authTag !== 'string'
        || !/^[a-f0-9]{32}$/u.test(encrypted.authTag)
        || typeof encrypted.ciphertext !== 'string'
        || !/^[a-f0-9]{64}$/u.test(encrypted.ciphertext)
    ) {
        throw new TypeError(
            'Invalid encrypted newsletter token.',
        );
    }

    let plaintext;

    try {
        const decipher = createDecipheriv(
            NEWSLETTER_TOKEN_SECURITY.ALGORITHM,
            key,
            Buffer.from(encrypted.iv, 'hex'),
            {
                authTagLength:
                    NEWSLETTER_TOKEN_SECURITY.AUTH_TAG_BYTES,
            },
        );

        decipher.setAAD(
            createAuthenticatedContext({
                subscriberId,
                tokenHash,
                keyId,
            }),
        );

        decipher.setAuthTag(
            Buffer.from(
                encrypted.authTag,
                'hex',
            ),
        );

        plaintext = Buffer.concat([
            decipher.update(
                Buffer.from(
                    encrypted.ciphertext,
                    'hex',
                ),
            ),
            decipher.final(),
        ]);

        const token =
            plaintext.toString('hex');

        if (
            !verifyRecoverableNewsletterToken(
                token,
                tokenHash,
            )
        ) {
            throw new Error(
                'Recovered token hash mismatch.',
            );
        }

        return token;
    } catch {
        throw new Error(
            'Newsletter token recovery failed.',
        );
    } finally {
        plaintext?.fill(0);
    }
}


/* =========================================================
   10. SHUTDOWN
========================================================= */

export function shutdownNewsletterTokenSecurity() {
    for (const key of securityState.keys.values()) {
        key.fill(0);
    }

    securityState = Object.freeze({
        enabled: false,
        activeKeyId: null,
        keys: new Map(),
    });

    return getNewsletterTokenSecurityStatus();
}


export default Object.freeze({
    configureNewsletterTokenSecurity,
    getNewsletterTokenSecurityStatus,
    hashRecoverableNewsletterToken,
    verifyRecoverableNewsletterToken,
    encryptNewsletterUnsubscribeToken,
    decryptNewsletterUnsubscribeToken,
    shutdownNewsletterTokenSecurity,
});
