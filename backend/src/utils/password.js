import bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'node:crypto';

import { authConfig } from '../config/env.js';

export function validatePassword(password) {
    if (typeof password !== 'string') {
        return {
            valid: false,
            message: 'Password must be a string.',
        };
    }

    if (
        password.length <
        authConfig.password.minLength
    ) {
        return {
            valid: false,
            message:
                `Password must contain at least ${authConfig.password.minLength} characters.`,
        };
    }

    const maximumBytes = Math.min(
        authConfig.password.maxBytes,
        72,
    );

    if (
        Buffer.byteLength(password, 'utf8') >
        maximumBytes
    ) {
        return {
            valid: false,
            message: 'Password exceeds the maximum allowed length.',
        };
    }

    return {
        valid: true,
        message: null,
    };
}

export async function hashPassword(password) {
    const validation = validatePassword(password);

    if (!validation.valid) {
        throw new TypeError(validation.message);
    }

    return bcrypt.hash(
        password,
        authConfig.password.hashRounds,
    );
}

export async function verifyPassword(
    password,
    passwordHash,
) {
    if (
        typeof password !== 'string' ||
        typeof passwordHash !== 'string' ||
        !passwordHash ||
        Buffer.byteLength(password, 'utf8') > 72
    ) {
        return false;
    }

    return bcrypt.compare(
        password,
        passwordHash,
    );
}

export function generateSecureToken(bytes = 32) {
    if (
        !Number.isSafeInteger(bytes) ||
        bytes < 16 ||
        bytes > 128
    ) {
        throw new RangeError('Invalid token length.');
    }

    return randomBytes(bytes).toString('hex');
}

export function hashToken(token) {
    if (typeof token !== 'string' || !token) {
        throw new TypeError('Invalid token.');
    }

    return createHash('sha256')
        .update(token, 'utf8')
        .digest('hex');
}
