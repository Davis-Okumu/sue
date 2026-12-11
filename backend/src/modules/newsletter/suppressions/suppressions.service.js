import {
    createSuppressionAddressHash,
} from '../delivery/delivery.eligibility.js';

import * as repository from './suppressions.repository.js';

const REASONS = new Set([
    'unsubscribe',
    'hard_bounce',
    'complaint',
    'manual',
    'provider_suppression',
    'invalid_address',
]);

const SOURCES = new Set([
    'subscriber',
    'provider',
    'administrator',
    'system',
]);

export async function suppressAddressWithinTransaction(
    connection,
    input,
    key,
) {
    if (
        !REASONS.has(input.reason)
        || !SOURCES.has(input.source)
        || typeof key?.version !== 'string'
        || !key.version
        || key.version.length > 50
        || !Buffer.isBuffer(key.secret)
        || key.secret.length < 32
    ) {
        throw new Error('INVALID_SUPPRESSION_CONFIGURATION');
    }

    if (input.source === 'administrator' && !input.adminId) {
        throw new Error('SUPPRESSION_ADMIN_REQUIRED');
    }

    const addressHash = createSuppressionAddressHash(
        input.email,
        key.secret,
    );

    await repository.insertSuppression(connection, {
        ...input,
        addressHash,
        hashKeyVersion: key.version,
    });

    return { suppressed: true };
}

export async function checkSuppressionWithinTransaction(
    connection,
    {
        subscriberId,
        email,
        keys,
        completeKeyRingVerified = false,
    },
) {
    if (
        completeKeyRingVerified !== true
        || !Array.isArray(keys)
        || keys.length < 1
        || keys.length > 20
    ) {
        throw new Error('SUPPRESSION_KEY_RING_UNVERIFIED');
    }

    const versions = new Set();

    const hashes = keys.map(key => {
        if (
            typeof key.version !== 'string'
            || !key.version
            || versions.has(key.version)
            || !Buffer.isBuffer(key.secret)
            || key.secret.length < 32
        ) {
            throw new Error('INVALID_SUPPRESSION_KEY');
        }

        versions.add(key.version);

        return {
            version: key.version,
            hash: createSuppressionAddressHash(
                email,
                key.secret,
            ),
        };
    });

    const records = await repository.findActiveSuppressions(
        connection,
        subscriberId,
        hashes,
    );

    return {
        checked: true,
        suppressed: records.length > 0,
        reasons: [...new Set(records.map(row => row.reason))],
    };
}
