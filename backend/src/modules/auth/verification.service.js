import {
    createHmac,
    randomInt,
    timingSafeEqual,
} from 'node:crypto';

import {
    appConfig,
    authConfig,
    emailConfig,
    sessionConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    AUTH_CODE_PURPOSES,
    AUTH_CUSTOMER_STATUSES,
    AUTH_OPERATION_RESULTS,
    findCustomerById,
    findCustomerByEmail,
    findLatestAuthenticationCode,
    createEmailVerificationCode,
    completeEmailVerification,
} from './auth.repository.js';

// ==================================================
// VERIFICATION CONSTANTS
// ==================================================

export const VERIFICATION_PURPOSES = Object.freeze({
    EMAIL: AUTH_CODE_PURPOSES.EMAIL_VERIFICATION,
});

export const VERIFICATION_STATUSES = Object.freeze({
    SENT: 'sent',
    VERIFIED: 'verified',
    ACCEPTED: 'accepted',
    ALREADY_VERIFIED: 'already_verified',
    INVALID: 'invalid',
    EXPIRED: 'expired',
    UNAVAILABLE: 'unavailable',
    COOLDOWN: 'cooldown',
    ATTEMPTS_EXHAUSTED: 'attempts_exhausted',
});

export const VERIFICATION_ERROR_CODES = Object.freeze({
    DISABLED: 'EMAIL_VERIFICATION_DISABLED',
    INVALID_CODE: 'INVALID_VERIFICATION_CODE',
    EXPIRED_CODE: 'VERIFICATION_CODE_EXPIRED',
    USED_CODE: 'VERIFICATION_CODE_USED',
    MAX_ATTEMPTS: 'VERIFICATION_ATTEMPTS_EXCEEDED',
    COOLDOWN: 'VERIFICATION_COOLDOWN_ACTIVE',
    DELIVERY_FAILED: 'VERIFICATION_DELIVERY_FAILED',
    DELIVERY_UNAVAILABLE: 'VERIFICATION_DELIVERY_UNAVAILABLE',
    ACCOUNT_UNAVAILABLE: 'ACCOUNT_UNAVAILABLE',
    CONFIGURATION_ERROR: 'VERIFICATION_CONFIGURATION_ERROR',
});

const HASH_VERSION = 'v1';

const HASH_DOMAIN = 'sue:auth:email-verification';

const DEFAULT_DELIVERY_TIMEOUT_MS = 15000;

const MAX_DELIVERY_TIMEOUT_MS = 60000;

const GENERIC_RESEND_MESSAGE =
    'If your account requires verification, a verification code will be sent to your email address.';

// ==================================================
// INTERNAL DELIVERY PROVIDER
// ==================================================

let emailDeliveryProvider = null;

let deliveryTimeoutMs = DEFAULT_DELIVERY_TIMEOUT_MS;

// ==================================================
// CONFIGURATION ERROR
// ==================================================

export class VerificationConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name = 'VerificationConfigurationError';

        this.code =
            VERIFICATION_ERROR_CODES.CONFIGURATION_ERROR;
    }
}

// ==================================================
// CONFIGURATION VALIDATION
// ==================================================

function assertPositiveInteger(
    value,
    name,
    maximum,
) {
    if (
        !Number.isSafeInteger(value)
        || value < 1
        || value > maximum
    ) {
        throw new VerificationConfigurationError(
            `Invalid verification configuration: ${name}.`,
        );
    }

    return value;
}

export function validateVerificationConfiguration() {
    const configuration =
        authConfig.emailVerification;

    if (
        !configuration
        || typeof configuration !== 'object'
    ) {
        throw new VerificationConfigurationError(
            'Email verification configuration is missing.',
        );
    }

    const codeLength = assertPositiveInteger(
        configuration.codeLength,
        'code length',
        10,
    );

    if (codeLength < 6) {
        throw new VerificationConfigurationError(
            'Verification codes must contain at least six digits.',
        );
    }

    const expiryMinutes = assertPositiveInteger(
        configuration.expiryMinutes,
        'expiry minutes',
        1440,
    );

    const maxAttempts = assertPositiveInteger(
        configuration.maxAttempts,
        'maximum attempts',
        100,
    );

    const resendSeconds = assertPositiveInteger(
        configuration.resendSeconds,
        'resend cooldown',
        86400,
    );

    if (
        resendSeconds >= expiryMinutes * 60
    ) {
        throw new VerificationConfigurationError(
            'The resend cooldown must be shorter than the verification expiry period.',
        );
    }

    if (
        typeof sessionConfig.secret !== 'string'
        || Buffer.byteLength(
            sessionConfig.secret,
            'utf8',
        ) < 32
    ) {
        throw new VerificationConfigurationError(
            'A secure application secret is required for verification code hashing.',
        );
    }

    return Object.freeze({
        codeLength,
        expiryMinutes,
        maxAttempts,
        resendSeconds,
    });
}

// ==================================================
// FEATURE AVAILABILITY
// ==================================================

export function isEmailVerificationEnabled() {
    return (
        authConfig.enabled === true
        && authConfig.emailVerification.enabled === true
    );
}

export function isVerificationDeliveryConfigured() {
    return (
        emailConfig.enabled === true
        && typeof emailDeliveryProvider === 'function'
    );
}

export function isEmailVerificationAvailable() {
    return (
        isEmailVerificationEnabled()
        && isVerificationDeliveryConfigured()
    );
}

function assertEmailVerificationEnabled() {
    if (!isEmailVerificationEnabled()) {
        throw ApiError.featureDisabled(
            'Email verification is currently unavailable.',
            VERIFICATION_ERROR_CODES.DISABLED,
        );
    }

    validateVerificationConfiguration();
}

function assertVerificationDeliveryAvailable() {
    if (!isVerificationDeliveryConfigured()) {
        throw ApiError.serviceUnavailable(
            'Verification email delivery is currently unavailable.',
            {
                code:
                    VERIFICATION_ERROR_CODES
                        .DELIVERY_UNAVAILABLE,
            },
        );
    }
}

// ==================================================
// EMAIL DELIVERY PROVIDER REGISTRATION
// ==================================================

export function configureVerificationEmailDelivery(
    provider,
    {
        timeoutMs = DEFAULT_DELIVERY_TIMEOUT_MS,
    } = {},
) {
    if (typeof provider !== 'function') {
        throw new VerificationConfigurationError(
            'The verification email provider must be a function.',
        );
    }

    deliveryTimeoutMs = assertPositiveInteger(
        timeoutMs,
        'email delivery timeout',
        MAX_DELIVERY_TIMEOUT_MS,
    );

    emailDeliveryProvider = provider;

    return {
        configured: true,
        timeoutMs: deliveryTimeoutMs,
    };
}

// ==================================================
// INTERNAL INPUT NORMALIZATION
// ==================================================

function normalizeCustomerId(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw new TypeError(
            'Invalid customer identifier.',
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new TypeError(
            'Invalid customer identifier.',
        );
    }

    const id = String(value);

    if (
        !/^[1-9][0-9]{0,19}$/u.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new TypeError(
            'Invalid customer identifier.',
        );
    }

    return id;
}

function normalizeEmail(value) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'A valid email address is required.',
        );
    }

    const email = value
        .trim()
        .toLowerCase();

    if (
        !email
        || email.length > 254
        || (email.includes('\r') || email.includes('\n') || email.includes('\u0000'))
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)
    ) {
        throw ApiError.badRequest(
            'A valid email address is required.',
        );
    }

    return email;
}

function normalizeVerificationCode(value) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'A valid verification code is required.',
            VERIFICATION_ERROR_CODES.INVALID_CODE,
        );
    }

    const code = value.trim();

    const {
        codeLength,
    } = validateVerificationConfiguration();

    const pattern = new RegExp(
        `^[0-9]{${codeLength}}$`,
        'u',
    );

    if (!pattern.test(code)) {
        throw ApiError.badRequest(
            'A valid verification code is required.',
            VERIFICATION_ERROR_CODES.INVALID_CODE,
        );
    }

    return code;
}

// ==================================================
// VERIFICATION CODE GENERATION
// ==================================================

export function generateVerificationCode() {
    const {
        codeLength,
    } = validateVerificationConfiguration();

    const upperBound = 10 ** codeLength;

    return randomInt(
        0,
        upperBound,
    )
        .toString()
        .padStart(codeLength, '0');
}

// ==================================================
// VERIFICATION HASHING KEY
// ==================================================

function getVerificationHashKey() {
    validateVerificationConfiguration();

    return createHmac(
        'sha256',
        sessionConfig.secret,
    )
        .update(HASH_DOMAIN, 'utf8')
        .digest();
}

// ==================================================
// VERIFICATION CODE HASHING
// ==================================================

export function hashVerificationCode(
    customerId,
    code,
) {
    const id = normalizeCustomerId(customerId);

    const normalizedCode =
        normalizeVerificationCode(code);

    const payload = JSON.stringify([
        HASH_VERSION,
        HASH_DOMAIN,
        id,
        VERIFICATION_PURPOSES.EMAIL,
        normalizedCode,
    ]);

    const digest = createHmac(
        'sha256',
        getVerificationHashKey(),
    )
        .update(payload, 'utf8')
        .digest('hex');

    return `${HASH_VERSION}:${digest}`;
}

// ==================================================
// CONSTANT-TIME HASH COMPARISON
// ==================================================

export function compareVerificationHashes(
    expectedHash,
    actualHash,
) {
    if (
        typeof expectedHash !== 'string'
        || typeof actualHash !== 'string'
    ) {
        return false;
    }

    const pattern = /^v1:[a-f0-9]{64}$/u;

    if (
        !pattern.test(expectedHash)
        || !pattern.test(actualHash)
    ) {
        return false;
    }

    const expected = Buffer.from(
        expectedHash.slice(3),
        'hex',
    );

    const actual = Buffer.from(
        actualHash.slice(3),
        'hex',
    );

    if (expected.length !== actual.length) {
        return false;
    }

    return timingSafeEqual(
        expected,
        actual,
    );
}

export function verifyCodeAgainstHash(
    customerId,
    code,
    storedHash,
) {
    const candidateHash = hashVerificationCode(
        customerId,
        code,
    );

    return compareVerificationHashes(
        storedHash,
        candidateHash,
    );
}

// ==================================================
// EMAIL TEMPLATE HELPERS
// ==================================================

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/gu, '&amp;')
        .replace(/</gu, '&lt;')
        .replace(/>/gu, '&gt;')
        .replace(/"/gu, '&quot;')
        .replace(/'/gu, '&#39;');
}

function sanitizeSubject(value) {
    return String(value)
        .replace(/[\r\n]/gu, ' ')
        .replaceAll('\u0000', ' ')
        .trim()
        .slice(0, 200);
}

function getApplicationName() {
    const name = String(
        appConfig.name || 'SUE',
    ).trim();

    return name || 'SUE';
}

// ==================================================
// VERIFICATION EMAIL TEMPLATE
// ==================================================

export function buildVerificationEmail({
    customer,
    code,
    expiryMinutes,
}) {
    const applicationName =
        getApplicationName();

    const recipient = normalizeEmail(
        customer.email,
    );

    const firstName = String(
        customer.first_name || 'there',
    ).trim();

    const verificationCode =
        normalizeVerificationCode(code);

    const expiry = assertPositiveInteger(
        expiryMinutes,
        'email template expiry',
        1440,
    );

    const safeApplicationName =
        escapeHtml(applicationName);

    const safeFirstName =
        escapeHtml(firstName);

    const safeCode =
        escapeHtml(verificationCode);

    const subject = sanitizeSubject(
        `Verify your email address | ${applicationName}`,
    );

    const text = [
        `Hello ${firstName},`,
        '',
        `Thank you for creating an account with ${applicationName}.`,
        '',
        'Your email verification code is:',
        '',
        verificationCode,
        '',
        `This code expires in ${expiry} minutes.`,
        '',
        'Do not share this code with anyone.',
        '',
        'If you did not request this verification, you can ignore this email.',
        '',
        'Kind regards,',
        `The ${applicationName} Team`,
    ].join('\n');

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    >
    <title>Email verification</title>
</head>

<body style="
    margin: 0;
    padding: 24px;
    background-color: #F6F2E9;
    font-family: Arial, sans-serif;
    color: #18201A;
">

    <table
        role="presentation"
        width="100%"
        cellspacing="0"
        cellpadding="0"
        style="max-width: 600px; margin: auto;"
    >
        <tr>
            <td style="
                background-color: #1D3523;
                color: #FFFFFF;
                padding: 28px;
                text-align: center;
            ">
                <h1 style="
                    margin: 0;
                    font-size: 24px;
                ">
                    ${safeApplicationName}
                </h1>
            </td>
        </tr>

        <tr>
            <td style="
                background-color: #FFFFFF;
                padding: 32px;
            ">
                <h2 style="
                    margin-top: 0;
                    color: #1D3523;
                    font-size: 22px;
                ">
                    Verify your email address
                </h2>

                <p>Hello ${safeFirstName},</p>

                <p style="line-height: 1.7;">
                    Thank you for creating an account
                    with ${safeApplicationName}.
                    Use the verification code below
                    to confirm your email address.
                </p>

                <div style="
                    background-color: #E8E9DB;
                    padding: 24px;
                    margin: 28px 0;
                    text-align: center;
                    border-radius: 8px;
                    color: #1D3523;
                    font-size: 32px;
                    font-weight: bold;
                    letter-spacing: 6px;
                ">
                    ${safeCode}
                </div>

                <p style="line-height: 1.7;">
                    This code expires in
                    <strong>${expiry} minutes.</strong>
                </p>

                <p style="line-height: 1.7;">
                    For your security, do not share
                    this code with anyone.
                </p>

                <p style="
                    color: #59645B;
                    font-size: 14px;
                    line-height: 1.7;
                ">
                    If you did not request this
                    verification, you can safely
                    ignore this email.
                </p>

                <p style="margin-bottom: 0;">
                    Kind regards,<br>
                    The ${safeApplicationName} Team
                </p>
            </td>
        </tr>

        <tr>
            <td style="
                padding: 20px;
                text-align: center;
                color: #59645B;
                font-size: 12px;
            ">
                ${safeApplicationName}
                — Automated account notification
            </td>
        </tr>
    </table>

</body>
</html>
    `.trim();

    return {
        to: recipient,
        subject,
        text,
        html,
    };
}

// ==================================================
// SAFE DELIVERY ERROR LOGGING
// ==================================================

function getSafeErrorCode(error) {
    const code = error?.code;

    if (
        typeof code === 'string'
        && /^[A-Z0-9_]{1,64}$/u.test(code)
    ) {
        return code;
    }

    return 'EMAIL_DELIVERY_ERROR';
}

function logVerificationDeliveryFailure(error) {
    console.error(
        JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'error',
            event: 'verification_email_delivery_failed',
            code: getSafeErrorCode(error),
        }),
    );
}

// ==================================================
// EMAIL DELIVERY WITH TIMEOUT
// ==================================================

async function deliverVerificationEmail(message) {
    assertVerificationDeliveryAvailable();

    const provider = emailDeliveryProvider;

    const controller = new AbortController();

    let timeout;

    try {
        const delivery = Promise.resolve()
            .then(() => provider({
                ...message,
                signal: controller.signal,
            }));

        const deadline = new Promise(
            (_resolve, reject) => {
                timeout = setTimeout(() => {
                    controller.abort();

                    const error = new Error(
                        'Verification email delivery timed out.',
                    );

                    error.code = 'EMAIL_DELIVERY_TIMEOUT';

                    reject(error);
                }, deliveryTimeoutMs);
            },
        );

        const result = await Promise.race([
            delivery,
            deadline,
        ]);

        if (
            result === false
            || result?.success === false
            || result?.accepted === false
            || (
                Array.isArray(result?.accepted)
                && result.accepted.length === 0
            )
        ) {
            const error = new Error(
                'The email provider rejected the message.',
            );

            error.code = 'EMAIL_DELIVERY_REJECTED';

            throw error;
        }

        return {
            accepted: true,
        };
    } catch (error) {
        logVerificationDeliveryFailure(error);

        throw ApiError.serviceUnavailable(
            'The verification email could not be sent. Please try again later.',
            {
                code:
                    VERIFICATION_ERROR_CODES
                        .DELIVERY_FAILED,
            },
        );
    } finally {
        clearTimeout(timeout);
    }
}

// ==================================================
// SAFE VERIFICATION RESPONSE
// ==================================================

function buildVerificationSentResponse(result) {
    const {
        codeLength,
        expiryMinutes,
        resendSeconds,
    } = validateVerificationConfiguration();

    return {
        sent: true,

        status:
            VERIFICATION_STATUSES.SENT,

        requiresEmailVerification: true,

        codeLength,

        expiresInSeconds:
            expiryMinutes * 60,

        resendAfterSeconds:
            result.resendAfterSeconds
            ?? resendSeconds,

        message:
            'A verification code has been sent to your email address.',
    };
}

function buildGenericResendResponse() {
    const {
        codeLength,
        expiryMinutes,
        resendSeconds,
    } = validateVerificationConfiguration();

    return {
        accepted: true,

        status:
            VERIFICATION_STATUSES.ACCEPTED,

        codeLength,

        expiresInSeconds:
            expiryMinutes * 60,

        resendAfterSeconds:
            resendSeconds,

        message:
            GENERIC_RESEND_MESSAGE,
    };
}

// ==================================================
// REPOSITORY ISSUE ERROR HANDLING
// ==================================================

function handleVerificationIssueFailure(result) {
    switch (result.status) {
        case AUTH_OPERATION_RESULTS.NOT_FOUND:
        case AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE:
            throw ApiError.forbidden(
                'This account is currently unavailable.',
                VERIFICATION_ERROR_CODES
                    .ACCOUNT_UNAVAILABLE,
            );

        case AUTH_OPERATION_RESULTS.ALREADY_VERIFIED:
            return {
                sent: false,
                verified: true,
                status:
                    VERIFICATION_STATUSES
                        .ALREADY_VERIFIED,
                requiresEmailVerification: false,
            };

        case AUTH_OPERATION_RESULTS.COOLDOWN_ACTIVE:
            throw ApiError.tooManyRequests(
                'Please wait before requesting another verification code.',
                {
                    code:
                        VERIFICATION_ERROR_CODES
                            .COOLDOWN,

                    retryAfter:
                        Math.max(
                            1,
                            Number(
                                result.retryAfterSeconds,
                            ) || 1,
                        ),
                },
            );

        default:
            throw ApiError.internal(
                'Unable to create a verification code.',
            );
    }
}

// ==================================================
// ISSUE AND DELIVER VERIFICATION CODE
// ==================================================

async function issueVerificationCode(customer) {
    assertEmailVerificationEnabled();

    assertVerificationDeliveryAvailable();

    if (
        !customer
        || customer.status
        !== AUTH_CUSTOMER_STATUSES.ACTIVE
    ) {
        throw ApiError.forbidden(
            'This account is currently unavailable.',
            VERIFICATION_ERROR_CODES
                .ACCOUNT_UNAVAILABLE,
        );
    }

    if (customer.email_verified_at) {
        return {
            sent: false,
            verified: true,
            status:
                VERIFICATION_STATUSES
                    .ALREADY_VERIFIED,
            requiresEmailVerification: false,
        };
    }

    const configuration =
        validateVerificationConfiguration();

    const customerId =
        normalizeCustomerId(customer.id);

    const code =
        generateVerificationCode();

    const codeHash =
        hashVerificationCode(
            customerId,
            code,
        );

    const result =
        await createEmailVerificationCode(
            customerId,
            {
                codeHash,

                expiryMinutes:
                    configuration.expiryMinutes,

                resendSeconds:
                    configuration.resendSeconds,
            },
        );

    if (!result.success) {
        return handleVerificationIssueFailure(
            result,
        );
    }

    // The repository supplies the current email address
    // from the customer row locked during code creation.

    const message = buildVerificationEmail({
        customer: {
            ...customer,
            email: result.email,
        },

        code,

        expiryMinutes:
            configuration.expiryMinutes,
    });

    // The database transaction has already committed.
    // Do not hold database locks while sending email.

    await deliverVerificationEmail(message);

    return buildVerificationSentResponse(result);
}

// ==================================================
// INITIAL EMAIL VERIFICATION
// ==================================================

export async function sendInitialVerificationCode(
    customerId,
) {
    assertEmailVerificationEnabled();

    assertVerificationDeliveryAvailable();

    const id = normalizeCustomerId(customerId);

    const customer = await findCustomerById(id);

    return issueVerificationCode(customer);
}

// ==================================================
// REGISTRATION VERIFICATION
// ==================================================

export async function sendRegistrationVerification(
    customer,
) {
    if (!isEmailVerificationEnabled()) {
        return {
            sent: false,
            requiresEmailVerification: false,
            status: VERIFICATION_STATUSES.UNAVAILABLE,
        };
    }

    if (!customer?.id) {
        throw new TypeError(
            'A registered customer is required.',
        );
    }

    return sendInitialVerificationCode(
        customer.id,
    );
}

// ==================================================
// PUBLIC RESEND VERIFICATION REQUEST
// ==================================================

export async function resendVerificationCode(
    data,
) {
    assertEmailVerificationEnabled();

    assertVerificationDeliveryAvailable();

    const email = normalizeEmail(data?.email);

    const response =
        buildGenericResendResponse();

    const customer = await findCustomerByEmail(
        email,
        {
            includeCredentials: false,
        },
    );

    // Do not reveal whether an email address belongs
    // to an existing account.

    if (
        !customer
        || customer.status
        !== AUTH_CUSTOMER_STATUSES.ACTIVE
        || customer.email_verified_at
    ) {
        return response;
    }

    try {
        await issueVerificationCode(customer);
    } catch (error) {
        const privateErrors = new Set([
            VERIFICATION_ERROR_CODES.COOLDOWN,
            VERIFICATION_ERROR_CODES.ACCOUNT_UNAVAILABLE,
            VERIFICATION_ERROR_CODES.DELIVERY_FAILED,
        ]);

        if (privateErrors.has(error?.code)) {
            return response;
        }

        throw error;
    }

    return response;
}

// ==================================================
// AUTHENTICATED RESEND REQUEST
// ==================================================

export async function resendVerificationForCustomer(
    customerId,
) {
    assertEmailVerificationEnabled();

    assertVerificationDeliveryAvailable();

    const customer = await findCustomerById(
        normalizeCustomerId(customerId),
    );

    return issueVerificationCode(customer);
}

// ==================================================
// VERIFICATION ERROR RESPONSES
// ==================================================

function invalidVerificationCodeError() {
    return ApiError.badRequest(
        'The verification code is invalid or has expired.',
        VERIFICATION_ERROR_CODES.INVALID_CODE,
    );
}

function handleVerificationCompletionFailure(
    result,
) {
    switch (result.status) {
        case AUTH_OPERATION_RESULTS.EXPIRED:
            throw ApiError.badRequest(
                'The verification code has expired. Request a new code.',
                VERIFICATION_ERROR_CODES.EXPIRED_CODE,
            );

        case AUTH_OPERATION_RESULTS.ALREADY_USED:
            throw ApiError.badRequest(
                'This verification code is no longer valid.',
                VERIFICATION_ERROR_CODES.USED_CODE,
            );

        case AUTH_OPERATION_RESULTS.MAX_ATTEMPTS_REACHED:
            throw ApiError.tooManyRequests(
                'The maximum verification attempts have been reached. Request a new code.',
                {
                    code:
                        VERIFICATION_ERROR_CODES
                            .MAX_ATTEMPTS,
                },
            );

        case AUTH_OPERATION_RESULTS.INVALID_CODE:
        case AUTH_OPERATION_RESULTS.NOT_FOUND:
        case AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE:
        case AUTH_OPERATION_RESULTS.ALREADY_VERIFIED:
            throw invalidVerificationCodeError();

        default:
            throw ApiError.internal(
                'Unable to complete email verification.',
            );
    }
}

// ==================================================
// VERIFY CUSTOMER EMAIL
// ==================================================

export async function verifyEmail(data) {
    assertEmailVerificationEnabled();

    const email = normalizeEmail(data?.email);

    const code =
        normalizeVerificationCode(data?.code);

    const customer = await findCustomerByEmail(
        email,
        {
            includeCredentials: false,
        },
    );

    if (
        !customer
        || customer.status
        !== AUTH_CUSTOMER_STATUSES.ACTIVE
        || customer.email_verified_at
    ) {
        throw invalidVerificationCodeError();
    }

    const customerId =
        normalizeCustomerId(customer.id);

    const record =
        await findLatestAuthenticationCode(
            customerId,
            VERIFICATION_PURPOSES.EMAIL,
        );

    if (!record) {
        throw invalidVerificationCodeError();
    }

    const configuration =
        validateVerificationConfiguration();

    const matches =
        verifyCodeAgainstHash(
            customerId,
            code,
            record.code_hash,
        );

    // The repository rechecks the code identifier,
    // stored hash, expiry, usage and attempt count
    // while holding the appropriate database locks.

    const result =
        await completeEmailVerification(
            customerId,
            {
                codeId:
                    String(record.id),

                expectedCodeHash:
                    record.code_hash,

                matches,

                maxAttempts:
                    configuration.maxAttempts,
            },
        );

    if (!result.success) {
        return handleVerificationCompletionFailure(
            result,
        );
    }

    return {
        verified: true,

        emailVerified: true,

        status:
            VERIFICATION_STATUSES.VERIFIED,

        requiresEmailVerification: false,

        requiresLogin: true,

        message:
            'Your email address has been successfully verified. You can now sign in.',
    };
}

// ==================================================
// CUSTOMER VERIFICATION STATUS
// ==================================================

export async function getCustomerVerificationStatus(
    customerId,
) {
    const id = normalizeCustomerId(customerId);

    const customer = await findCustomerById(id);

    if (!customer) {
        throw ApiError.notFound(
            'Customer not found.',
        );
    }

    const emailVerified = Boolean(
        customer.email_verified_at,
    );

    return {
        enabled:
            isEmailVerificationEnabled(),

        emailVerified,

        requiresEmailVerification:
            isEmailVerificationEnabled()
            && !emailVerified,
    };
}

// ==================================================
// REQUIRE VERIFIED CUSTOMER EMAIL
// ==================================================

export function requiresEmailVerification(
    customer,
) {
    if (!isEmailVerificationEnabled()) {
        return false;
    }

    return !(customer?.email_verified_at
        || customer?.emailVerified === true);
}

export function assertCustomerEmailVerified(
    customer,
) {
    if (requiresEmailVerification(customer)) {
        throw ApiError.forbidden(
            'Please verify your email address before continuing.',
            'EMAIL_NOT_VERIFIED',
        );
    }

    return true;
}

// ==================================================
// REGISTRATION VERIFICATION READINESS
// ==================================================

export function assertRegistrationVerificationReady() {
    if (!isEmailVerificationEnabled()) {
        return true;
    }

    validateVerificationConfiguration();

    assertVerificationDeliveryAvailable();

    return true;
}

// ==================================================
// SAFE CONFIGURATION SUMMARY
// ==================================================

export function getVerificationConfiguration() {
    const configuration =
        validateVerificationConfiguration();

    return {
        enabled:
            isEmailVerificationEnabled(),

        deliveryConfigured:
            isVerificationDeliveryConfigured(),

        available:
            isEmailVerificationAvailable(),

        codeLength:
            configuration.codeLength,

        expiryMinutes:
            configuration.expiryMinutes,

        maxAttempts:
            configuration.maxAttempts,

        resendSeconds:
            configuration.resendSeconds,

        deliveryTimeoutMs,

        hashAlgorithm: 'HMAC-SHA256',

        hashVersion: HASH_VERSION,

        singleUse: true,

        persistentAttempts: true,

        persistentCooldown: true,

        automaticLoginAfterVerification: false,
    };
}

// ==================================================
// CENTRAL VERIFICATION SERVICE EXPORT
// ==================================================

export const verificationService = Object.freeze({
    validateVerificationConfiguration,

    isEmailVerificationEnabled,
    isVerificationDeliveryConfigured,
    isEmailVerificationAvailable,

    configureVerificationEmailDelivery,

    generateVerificationCode,
    hashVerificationCode,
    compareVerificationHashes,
    verifyCodeAgainstHash,

    buildVerificationEmail,

    sendInitialVerificationCode,
    sendRegistrationVerification,

    resendVerificationCode,
    resendVerificationForCustomer,

    verifyEmail,

    getCustomerVerificationStatus,

    requiresEmailVerification,
    assertCustomerEmailVerified,

    assertRegistrationVerificationReady,

    getVerificationConfiguration,
});

export default verificationService;
