import {
    appConfig,
    authConfig,
    emailConfig,
    frontendConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    generateSecureToken,
    hashToken,
    hashPassword,
    validatePassword,
} from '../../utils/password.js';

import {
    AUTH_CUSTOMER_STATUSES,
    AUTH_OPERATION_RESULTS,
    findCustomerByEmail,
    createPasswordResetToken,
    getPasswordResetTokenState,
    completePasswordReset,
} from './auth.repository.js';

import {
    authEmailSchema,
    passwordResetTokenSchema,
    newPasswordSchema,
} from './auth.validation.js';

// ==================================================
// PASSWORD RESET CONSTANTS
// ==================================================

export const PASSWORD_RESET_STATUSES = Object.freeze({
    ACCEPTED: 'accepted',
    VALID: 'valid',
    INVALID: 'invalid',
    EXPIRED: 'expired',
    COMPLETED: 'completed',
    UNAVAILABLE: 'unavailable',
});

export const PASSWORD_RESET_ERROR_CODES = Object.freeze({
    DISABLED: 'PASSWORD_RESET_DISABLED',

    INVALID_TOKEN: 'INVALID_RESET_TOKEN',

    EXPIRED_TOKEN: 'RESET_TOKEN_EXPIRED',

    USED_TOKEN: 'RESET_TOKEN_USED',

    INVALID_PASSWORD: 'INVALID_PASSWORD',

    DELIVERY_FAILED: 'PASSWORD_RESET_DELIVERY_FAILED',

    DELIVERY_UNAVAILABLE:
        'PASSWORD_RESET_DELIVERY_UNAVAILABLE',

    CONFIGURATION_ERROR:
        'PASSWORD_RESET_CONFIGURATION_ERROR',

    ACCOUNT_UNAVAILABLE: 'ACCOUNT_UNAVAILABLE',

    RESET_FAILED: 'PASSWORD_RESET_FAILED',
});

const RESET_TOKEN_BYTES = 32;

const RESET_TOKEN_LENGTH = 64;

const RESET_PASSWORD_PATH = '/reset-password';

const DEFAULT_RESEND_SECONDS = 60;

const DEFAULT_DELIVERY_TIMEOUT_MS = 15000;

const MAX_DELIVERY_TIMEOUT_MS = 60000;

const GENERIC_RECOVERY_MESSAGE =
    'If an eligible account exists for this email address, password reset instructions will be sent to it.';

// ==================================================
// EMAIL DELIVERY PROVIDER
// ==================================================

let emailDeliveryProvider = null;

let deliveryTimeoutMs = DEFAULT_DELIVERY_TIMEOUT_MS;

// ==================================================
// CONFIGURATION ERROR
// ==================================================

export class PasswordResetConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name =
            'PasswordResetConfigurationError';

        this.code =
            PASSWORD_RESET_ERROR_CODES
                .CONFIGURATION_ERROR;
    }
}

// ==================================================
// INTERNAL CONFIGURATION VALIDATION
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
        throw new PasswordResetConfigurationError(
            `Invalid password reset configuration: ${name}.`,
        );
    }

    return value;
}

function getFrontendOrigin() {
    let url;

    try {
        url = new URL(frontendConfig.url);
    } catch {
        throw new PasswordResetConfigurationError(
            'A valid storefront URL is required.',
        );
    }

    if (
        !['http:', 'https:'].includes(url.protocol)
        || url.username
        || url.password
        || url.search
        || url.hash
    ) {
        throw new PasswordResetConfigurationError(
            'The storefront URL is invalid.',
        );
    }

    if (
        appConfig.isProduction
        && url.protocol !== 'https:'
    ) {
        throw new PasswordResetConfigurationError(
            'Password recovery requires HTTPS in production.',
        );
    }

    return url.origin;
}

export function validatePasswordResetConfiguration() {
    const configuration =
        authConfig.passwordReset;

    if (
        !configuration
        || typeof configuration !== 'object'
    ) {
        throw new PasswordResetConfigurationError(
            'Password reset configuration is missing.',
        );
    }

    const expiryMinutes = assertPositiveInteger(
        configuration.expiryMinutes,
        'token expiry',
        1440,
    );

    const resendSeconds = assertPositiveInteger(
        configuration.resendSeconds
        ?? DEFAULT_RESEND_SECONDS,
        'resend cooldown',
        86400,
    );

    if (
        resendSeconds >= expiryMinutes * 60
    ) {
        throw new PasswordResetConfigurationError(
            'The resend cooldown must be shorter than the token expiry period.',
        );
    }

    return Object.freeze({
        expiryMinutes,

        resendSeconds,

        tokenBytes: RESET_TOKEN_BYTES,

        tokenLength: RESET_TOKEN_LENGTH,

        frontendOrigin: getFrontendOrigin(),

        resetPasswordPath: RESET_PASSWORD_PATH,
    });
}

// ==================================================
// FEATURE AVAILABILITY
// ==================================================

export function isPasswordResetEnabled() {
    return (
        authConfig.enabled === true
        && authConfig.passwordReset.enabled === true
    );
}

export function isPasswordResetDeliveryConfigured() {
    return (
        emailConfig.enabled === true
        && typeof emailDeliveryProvider === 'function'
    );
}

export function isPasswordResetAvailable() {
    return (
        isPasswordResetEnabled()
        && isPasswordResetDeliveryConfigured()
    );
}

function assertPasswordResetEnabled() {
    if (!isPasswordResetEnabled()) {
        throw ApiError.featureDisabled(
            'Password recovery is currently unavailable.',
            PASSWORD_RESET_ERROR_CODES.DISABLED,
        );
    }

    validatePasswordResetConfiguration();
}

function assertPasswordResetDeliveryAvailable() {
    if (!isPasswordResetDeliveryConfigured()) {
        throw ApiError.serviceUnavailable(
            'Password recovery email delivery is currently unavailable.',
            {
                code:
                    PASSWORD_RESET_ERROR_CODES
                        .DELIVERY_UNAVAILABLE,
            },
        );
    }
}

// ==================================================
// CONFIGURE EMAIL DELIVERY
// ==================================================

export function configurePasswordResetEmailDelivery(
    provider,
    {
        timeoutMs = DEFAULT_DELIVERY_TIMEOUT_MS,
    } = {},
) {
    if (typeof provider !== 'function') {
        throw new PasswordResetConfigurationError(
            'The password reset email provider must be a function.',
        );
    }

    deliveryTimeoutMs = assertPositiveInteger(
        timeoutMs,
        'delivery timeout',
        MAX_DELIVERY_TIMEOUT_MS,
    );

    emailDeliveryProvider = provider;

    return {
        configured: true,

        timeoutMs: deliveryTimeoutMs,
    };
}

// ==================================================
// INPUT VALIDATION
// ==================================================

function normalizeRecoveryEmail(value) {
    const result =
        authEmailSchema.safeParse(value);

    if (!result.success) {
        throw ApiError.badRequest(
            'A valid email address is required.',
            'INVALID_EMAIL_ADDRESS',
        );
    }

    return result.data;
}

function normalizeResetToken(value) {
    const result =
        passwordResetTokenSchema.safeParse(value);

    if (!result.success) {
        throw ApiError.badRequest(
            'The password reset token is invalid or has expired.',
            PASSWORD_RESET_ERROR_CODES.INVALID_TOKEN,
        );
    }

    return result.data;
}

function normalizeNewPassword(value) {
    const parsed =
        newPasswordSchema.safeParse(value);

    if (!parsed.success) {
        throw ApiError.badRequest(
            parsed.error.issues[0]?.message
            ?? 'The new password is invalid.',

            PASSWORD_RESET_ERROR_CODES.INVALID_PASSWORD,
        );
    }

    const validation =
        validatePassword(parsed.data);

    if (!validation.valid) {
        throw ApiError.badRequest(
            validation.message,

            PASSWORD_RESET_ERROR_CODES.INVALID_PASSWORD,
        );
    }

    return parsed.data;
}

// ==================================================
// SECURE TOKEN GENERATION
// ==================================================

export function generatePasswordResetToken() {
    const token = generateSecureToken(
        RESET_TOKEN_BYTES,
    );

    if (
        typeof token !== 'string'
        || !/^[a-f0-9]{64}$/u.test(token)
    ) {
        throw new PasswordResetConfigurationError(
            'The generated password reset token has an invalid format.',
        );
    }

    return token;
}

// ==================================================
// PASSWORD RESET TOKEN HASHING
// ==================================================

export function hashPasswordResetToken(token) {
    const normalizedToken =
        normalizeResetToken(token);

    const tokenHash =
        hashToken(normalizedToken);

    if (
        typeof tokenHash !== 'string'
        || !/^[a-f0-9]{64}$/u.test(tokenHash)
    ) {
        throw new PasswordResetConfigurationError(
            'The password reset token hash is invalid.',
        );
    }

    return tokenHash;
}

// ==================================================
// RESET PASSWORD URL
// ==================================================

export function buildPasswordResetUrl(token) {
    const normalizedToken =
        normalizeResetToken(token);

    const configuration =
        validatePasswordResetConfiguration();

    const url = new URL(
        configuration.resetPasswordPath,
        configuration.frontendOrigin,
    );

    url.searchParams.set(
        'token',
        normalizedToken,
    );

    return url.toString();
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
    return String(
        appConfig.name || 'SUE',
    ).trim() || 'SUE';
}

function getCustomerFirstName(customer) {
    return String(
        customer?.first_name || 'there',
    ).trim() || 'there';
}

// ==================================================
// PASSWORD RESET EMAIL TEMPLATE
// ==================================================

export function buildPasswordResetEmail({
    customer,
    token,
    expiryMinutes,
}) {
    const applicationName =
        getApplicationName();

    const firstName =
        getCustomerFirstName(customer);

    const recipient =
        normalizeRecoveryEmail(customer.email);

    const resetUrl =
        buildPasswordResetUrl(token);

    const expiry = assertPositiveInteger(
        expiryMinutes,
        'email template expiry',
        1440,
    );

    const safeApplicationName =
        escapeHtml(applicationName);

    const safeFirstName =
        escapeHtml(firstName);

    const safeResetUrl =
        escapeHtml(resetUrl);

    const subject = sanitizeSubject(
        `Reset your password | ${applicationName}`,
    );

    const text = [
        `Hello ${firstName},`,
        '',
        `We received a request to reset the password for your ${applicationName} account.`,
        '',
        'Use the following link to choose a new password:',
        '',
        resetUrl,
        '',
        `This link expires in ${expiry} minutes and can only be used once.`,
        '',
        'If you did not request a password reset, you can ignore this email. Your existing password will remain unchanged.',
        '',
        'Do not share this password reset link with anyone.',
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

    <title>Reset your password</title>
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
        style="
            max-width: 600px;
            margin: auto;
        "
    >
        <tr>
            <td style="
                padding: 28px;
                background-color: #1D3523;
                color: #FFFFFF;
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
                    Reset your password
                </h2>

                <p>Hello ${safeFirstName},</p>

                <p style="line-height: 1.7;">
                    We received a request to reset
                    the password for your
                    ${safeApplicationName} account.
                </p>

                <p style="line-height: 1.7;">
                    Select the button below to
                    choose a new password.
                </p>

                <table
                    role="presentation"
                    cellspacing="0"
                    cellpadding="0"
                    style="margin: 28px auto;"
                >
                    <tr>
                        <td style="
                            background-color: #3B592D;
                            border-radius: 6px;
                            text-align: center;
                        ">
                            <a
                                href="${safeResetUrl}"
                                style="
                                    display: inline-block;
                                    padding: 16px 28px;
                                    color: #FFFFFF;
                                    text-decoration: none;
                                    font-weight: bold;
                                "
                            >
                                Reset Password
                            </a>
                        </td>
                    </tr>
                </table>

                <p style="line-height: 1.7;">
                    This link expires in
                    <strong>${expiry} minutes</strong>
                    and can only be used once.
                </p>

                <p style="
                    color: #59645B;
                    font-size: 14px;
                    line-height: 1.7;
                ">
                    If the button does not work,
                    copy the following link into
                    your browser:
                </p>

                <p style="
                    background-color: #E8E9DB;
                    padding: 16px;
                    font-size: 12px;
                    overflow-wrap: anywhere;
                    word-break: break-all;
                ">
                    ${safeResetUrl}
                </p>

                <p style="
                    color: #59645B;
                    font-size: 14px;
                    line-height: 1.7;
                ">
                    If you did not request a password
                    reset, you can safely ignore this
                    email. Your existing password
                    will remain unchanged.
                </p>

                <p style="line-height: 1.7;">
                    Do not share this password
                    reset link with anyone.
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

function getSafeDeliveryErrorCode(error) {
    const code = error?.code;

    if (
        typeof code === 'string'
        && /^[A-Z0-9_]{1,64}$/u.test(code)
    ) {
        return code;
    }

    return 'EMAIL_DELIVERY_ERROR';
}

function logPasswordResetDeliveryFailure(error) {
    console.error(
        JSON.stringify({
            timestamp: new Date().toISOString(),

            level: 'error',

            event: 'password_reset_email_delivery_failed',

            code: getSafeDeliveryErrorCode(error),
        }),
    );
}

// ==================================================
// EMAIL DELIVERY
// ==================================================

async function deliverPasswordResetEmail(message) {
    assertPasswordResetDeliveryAvailable();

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
                        'Password reset email delivery timed out.',
                    );

                    error.code =
                        'EMAIL_DELIVERY_TIMEOUT';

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

            error.code =
                'EMAIL_DELIVERY_REJECTED';

            throw error;
        }

        return {
            accepted: true,
        };
    } catch (error) {
        logPasswordResetDeliveryFailure(error);

        throw ApiError.serviceUnavailable(
            'Password reset email delivery failed.',
            {
                code:
                    PASSWORD_RESET_ERROR_CODES
                        .DELIVERY_FAILED,
            },
        );
    } finally {
        clearTimeout(timeout);
    }
}

// ==================================================
// GENERIC RECOVERY RESPONSE
// ==================================================

function buildRecoveryAcceptedResponse() {
    const configuration =
        validatePasswordResetConfiguration();

    return {
        accepted: true,

        status:
            PASSWORD_RESET_STATUSES.ACCEPTED,

        resendAfterSeconds:
            configuration.resendSeconds,

        message:
            GENERIC_RECOVERY_MESSAGE,
    };
}

// ==================================================
// CUSTOMER ELIGIBILITY
// ==================================================

function isCustomerEligibleForPasswordReset(
    customer,
) {
    return Boolean(
        customer
        && customer.status
        === AUTH_CUSTOMER_STATUSES.ACTIVE
        && typeof customer.password_hash === 'string'
        && customer.password_hash.length > 0,
    );
}

// ==================================================
// ISSUE PASSWORD RESET TOKEN
// ==================================================

async function issuePasswordResetToken(customer) {
    assertPasswordResetEnabled();

    assertPasswordResetDeliveryAvailable();

    if (
        !isCustomerEligibleForPasswordReset(
            customer,
        )
    ) {
        return {
            issued: false,

            status:
                AUTH_OPERATION_RESULTS
                    .ACCOUNT_UNAVAILABLE,
        };
    }

    const configuration =
        validatePasswordResetConfiguration();

    const token =
        generatePasswordResetToken();

    const tokenHash =
        hashPasswordResetToken(token);

    const result =
        await createPasswordResetToken(
            customer.id,
            {
                tokenHash,

                expiryMinutes:
                    configuration.expiryMinutes,

                resendSeconds:
                    configuration.resendSeconds,
            },
        );

    if (!result.success) {
        switch (result.status) {
            case AUTH_OPERATION_RESULTS.NOT_FOUND:
            case AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE:
            case AUTH_OPERATION_RESULTS.COOLDOWN_ACTIVE:
                return {
                    issued: false,

                    status: result.status,
                };

            default:
                throw ApiError.internal(
                    'Unable to create a password reset token.',
                    {
                        code:
                            PASSWORD_RESET_ERROR_CODES
                                .RESET_FAILED,
                    },
                );
        }
    }

    // Use the email address obtained from the locked
    // customer record during token creation.

    const message = buildPasswordResetEmail({
        customer: {
            ...customer,

            email: result.email,
        },

        token,

        expiryMinutes:
            configuration.expiryMinutes,
    });

    // Token creation has committed before the external
    // email provider is contacted.

    await deliverPasswordResetEmail(message);

    return {
        issued: true,

        status:
            AUTH_OPERATION_RESULTS.SUCCESS,
    };
}

// ==================================================
// FORGOT PASSWORD
// ==================================================

export async function forgotPassword(data) {
    assertPasswordResetEnabled();

    assertPasswordResetDeliveryAvailable();

    const email =
        normalizeRecoveryEmail(data?.email);

    const response =
        buildRecoveryAcceptedResponse();

    const customer = await findCustomerByEmail(
        email,
        {
            includeCredentials: true,
        },
    );

    // Return the same public response for missing,
    // suspended, inactive and ineligible accounts.

    if (
        !isCustomerEligibleForPasswordReset(
            customer,
        )
    ) {
        return response;
    }

    try {
        await issuePasswordResetToken(customer);
    } catch (error) {
        if (
            error?.code
            === PASSWORD_RESET_ERROR_CODES
                .DELIVERY_FAILED
        ) {
            // Avoid disclosing account existence
            // through delivery-specific responses.

            return response;
        }

        throw error;
    }

    return response;
}

// ==================================================
// PASSWORD RESET TOKEN ERROR HANDLING
// ==================================================

function createInvalidResetTokenError() {
    return ApiError.badRequest(
        'The password reset link is invalid or has expired. Request a new password reset link.',

        PASSWORD_RESET_ERROR_CODES.INVALID_TOKEN,
    );
}

function handleResetOperationFailure(result) {
    switch (result.status) {
        case AUTH_OPERATION_RESULTS.EXPIRED:
            throw ApiError.badRequest(
                'Your password reset link has expired. Request a new link.',

                PASSWORD_RESET_ERROR_CODES.EXPIRED_TOKEN,
            );

        case AUTH_OPERATION_RESULTS.ALREADY_USED:
            throw ApiError.badRequest(
                'This password reset link is no longer valid.',

                PASSWORD_RESET_ERROR_CODES.USED_TOKEN,
            );

        case AUTH_OPERATION_RESULTS.INVALID_TOKEN:
        case AUTH_OPERATION_RESULTS.NOT_FOUND:
        case AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE:
            throw createInvalidResetTokenError();

        default:
            throw ApiError.internal(
                'Unable to reset the account password.',

                {
                    code:
                        PASSWORD_RESET_ERROR_CODES
                            .RESET_FAILED,
                },
            );
    }
}

// ==================================================
// VALIDATE PASSWORD RESET TOKEN
// ==================================================

export async function validateResetToken(data) {
    assertPasswordResetEnabled();

    const token =
        normalizeResetToken(data?.token);

    const tokenHash =
        hashPasswordResetToken(token);

    const result =
        await getPasswordResetTokenState(
            tokenHash,
        );

    if (!result.success) {
        const invalidStatuses = new Set([
            AUTH_OPERATION_RESULTS.INVALID_TOKEN,

            AUTH_OPERATION_RESULTS.EXPIRED,

            AUTH_OPERATION_RESULTS.ALREADY_USED,

            AUTH_OPERATION_RESULTS.NOT_FOUND,

            AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
        ]);

        if (!invalidStatuses.has(result.status)) {
            throw ApiError.internal(
                'Unable to validate the password reset token.',
            );
        }

        return {
            valid: false,

            status:
                PASSWORD_RESET_STATUSES.INVALID,

            message:
                'The password reset link is invalid or has expired.',
        };
    }

    return {
        valid: true,

        status:
            PASSWORD_RESET_STATUSES.VALID,

        message:
            'The password reset link is valid.',
    };
}

// ==================================================
// COMPLETE PASSWORD RESET
// ==================================================

export async function resetPassword(data) {
    assertPasswordResetEnabled();

    const token =
        normalizeResetToken(data?.token);

    const password =
        normalizeNewPassword(data?.password);

    const tokenHash =
        hashPasswordResetToken(token);

    // Check eligibility before performing the
    // computationally expensive password hash.

    const tokenState =
        await getPasswordResetTokenState(
            tokenHash,
        );

    if (!tokenState.success) {
        return handleResetOperationFailure(
            tokenState,
        );
    }

    const passwordHash =
        await hashPassword(password);

    // The repository independently rechecks token
    // validity and account state inside a transaction.
    //
    // It also:
    // - Updates the password hash.
    // - Increments the authentication version.
    // - Clears failed login attempts.
    // - Clears the account lockout.
    // - Invalidates outstanding reset tokens.

    const result =
        await completePasswordReset({
            tokenHash,
            passwordHash,
        });

    if (!result.success) {
        return handleResetOperationFailure(
            result,
        );
    }

    // Never return password hashes, reset tokens,
    // internal customer identifiers or auth versions.

    return {
        reset: true,

        passwordReset: true,

        status:
            PASSWORD_RESET_STATUSES.COMPLETED,

        requiresLogin: true,

        sessionsInvalidated: true,

        message:
            'Your password has been successfully reset. Please sign in using your new password.',
    };
}

// ==================================================
// PASSWORD RESET READINESS
// ==================================================

export function assertPasswordResetReady() {
    if (!isPasswordResetEnabled()) {
        return false;
    }

    validatePasswordResetConfiguration();

    assertPasswordResetDeliveryAvailable();

    return true;
}

// ==================================================
// SAFE CONFIGURATION SUMMARY
// ==================================================

export function getPasswordResetConfiguration() {
    const configuration =
        validatePasswordResetConfiguration();

    return {
        enabled:
            isPasswordResetEnabled(),

        available:
            isPasswordResetAvailable(),

        deliveryConfigured:
            isPasswordResetDeliveryConfigured(),

        expiryMinutes:
            configuration.expiryMinutes,

        resendSeconds:
            configuration.resendSeconds,

        tokenBytes:
            configuration.tokenBytes,

        tokenLength:
            configuration.tokenLength,

        deliveryTimeoutMs,

        resetPasswordPath:
            configuration.resetPasswordPath,

        tokenHashAlgorithm: 'SHA-256',

        singleUse: true,

        persistentCooldown: true,

        invalidatePreviousTokens: true,

        invalidateExistingSessions: true,

        resetFailedLoginAttempts: true,

        automaticLoginAfterReset: false,
    };
}

// ==================================================
// CENTRAL PASSWORD RESET SERVICE EXPORT
// ==================================================

export const passwordResetService = Object.freeze({
    validatePasswordResetConfiguration,

    isPasswordResetEnabled,

    isPasswordResetDeliveryConfigured,

    isPasswordResetAvailable,

    configurePasswordResetEmailDelivery,

    generatePasswordResetToken,

    hashPasswordResetToken,

    buildPasswordResetUrl,

    buildPasswordResetEmail,

    forgotPassword,

    validateResetToken,

    resetPassword,

    assertPasswordResetReady,

    getPasswordResetConfiguration,
});

export default passwordResetService;
