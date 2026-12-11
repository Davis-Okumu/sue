import {
    randomUUID,
    createHash,
} from 'node:crypto';

import {
    withTransaction,
} from '../../../config/database.js';

import {
    evaluateDeliveryEligibility,
} from '../delivery/delivery.eligibility.js';

import {
    ELIGIBILITY_POLICY_VERSION,
} from '../shared/newsletter.constants.js';

import {
    QUEUE_CODES,
    QUEUE_LIMITS,
    QUEUE_PREPARATION_ENABLED,
} from './queue.constants.js';

import {
    buildSnapshotCandidate,
} from './snapshots.service.js';

import {
    insertCampaignSnapshot,
} from './snapshots.repository.js';

import * as repository from './recipients.repository.js';

function selectionSource(segment) {
    if (!segment) {
        return 'all_eligible';
    }

    if (segment.segmentType === 'static') {
        return 'static_segment';
    }

    if (segment.segmentType === 'dynamic') {
        return 'dynamic_segment';
    }

    throw new Error(QUEUE_CODES.INVALID_AUDIENCE);
}

export function createDeliveryIdempotencyKey(
    campaignId,
    subscriberId,
) {
    return createHash('sha256')
        .update(
            `sue-campaign-v1:${campaignId}:${subscriberId}`,
            'utf8',
        )
        .digest('hex');
}

export async function collectRecipientCandidates(
    connection,
    {
        segment,
        checkSuppression,
        consentVersion,
    },
) {
    if (typeof checkSuppression !== 'function') {
        throw new Error(QUEUE_CODES.SUPPRESSION_UNAVAILABLE);
    }

    const recipients = [];
    const seen = new Set();

    let cursor = null;

    while (true) {
        const rows = await repository.listAudienceCandidates(
            connection,
            {
                segment,
                cursor,
                limit: QUEUE_LIMITS.RECIPIENT_PAGE_SIZE,
            },
        );

        if (!Array.isArray(rows)) {
            throw new Error('INVALID_AUDIENCE_RESULT');
        }

        if (rows.length === 0) {
            break;
        }

        for (const subscriber of rows) {
            if (seen.has(subscriber.id)) {
                throw new Error('DUPLICATE_AUDIENCE_CANDIDATE');
            }

            seen.add(subscriber.id);

            if (
                seen.size >
                QUEUE_LIMITS.MAX_PREPARATION_RECIPIENTS
            ) {
                throw new Error(QUEUE_CODES.RECIPIENT_LIMIT);
            }

            const eligibility =
                await evaluateDeliveryEligibility({
                    subscriber,
                    checkSuppression,
                });

            if (
                eligibility.consentEligible
                && eligibility.suppressionChecked !== true
            ) {
                throw new Error(
                    QUEUE_CODES.SUPPRESSION_UNAVAILABLE,
                );
            }

            const currentConsent =
                subscriber.consent_version === consentVersion;

            const eligible =
                eligibility.eligible === true
                && eligibility.suppressionChecked === true
                && currentConsent;

            recipients.push({
                subscriberId: subscriber.id,
                status: eligible ? 'eligible' : 'excluded',
                selectionSource: selectionSource(segment),
                consentAcceptedAt: subscriber.consent_accepted_at,
                privacyPolicyVersion: subscriber.privacy_policy_version,
                consentVersion: subscriber.consent_version,
                eligibilityPolicyVersion: ELIGIBILITY_POLICY_VERSION,
                exclusionCode: eligible
                    ? null
                    : (
                        eligibility.code
                        ?? QUEUE_CODES.CONSENT_REQUIRED
                    ),
            });
        }

        cursor = rows[rows.length - 1].id;

        if (rows.length < QUEUE_LIMITS.RECIPIENT_PAGE_SIZE) {
            break;
        }
    }

    return recipients;
}

export async function persistPreparedRecipients(
    connection,
    {
        snapshot,
        recipients,
    },
) {
    if (
        !Array.isArray(recipients)
        || recipients.length >
            QUEUE_LIMITS.MAX_PREPARATION_RECIPIENTS
    ) {
        throw new Error(QUEUE_CODES.RECIPIENT_LIMIT);
    }

    const seen = new Set();
    let eligibleCount = 0;

    for (const recipient of recipients) {
        if (seen.has(recipient.subscriberId)) {
            throw new Error('DUPLICATE_PREPARED_RECIPIENT');
        }

        seen.add(recipient.subscriberId);

        if (
            !['eligible', 'excluded'].includes(
                recipient.status,
            )
        ) {
            throw new Error('INVALID_RECIPIENT_STATUS');
        }

        const recipientId =
            await repository.insertCampaignRecipient(
                connection,
                {
                    ...recipient,
                    campaignId: snapshot.campaignId,
                    snapshotId: snapshot.id,
                    recipientKey: randomUUID(),
                },
            );

        if (recipient.status === 'eligible') {
            await repository.insertPendingDelivery(
                connection,
                {
                    campaignId: snapshot.campaignId,
                    recipientId,
                    deliveryKey: randomUUID(),
                    idempotencyKey:
                        createDeliveryIdempotencyKey(
                            snapshot.campaignId,
                            recipient.subscriberId,
                        ),
                    maxAttempts:
                        QUEUE_LIMITS.DEFAULT_MAX_ATTEMPTS,
                },
            );

            eligibleCount++;
        }
    }

    const counts =
        await repository.countPreparedRecipients(
            connection,
            snapshot.campaignId,
        );

    if (
        counts.total !== recipients.length
        || counts.eligible !== eligibleCount
        || counts.excluded !== recipients.length - eligibleCount
    ) {
        throw new Error('RECIPIENT_PERSISTENCE_MISMATCH');
    }

    return counts;
}

export async function prepareCampaignWithinTransaction(
    connection,
    {
        campaignId,
        expectedRevision,
        adminId,
        checkSuppression,
    },
) {
    if (!QUEUE_PREPARATION_ENABLED) {
        throw new Error(QUEUE_CODES.DISABLED);
    }

    const candidate = await buildSnapshotCandidate(
        connection,
        {
            campaignId,
            expectedRevision,
            adminId,
        },
    );

    const recipients = await collectRecipientCandidates(
        connection,
        {
            segment: candidate.segment,
            checkSuppression,
            consentVersion:
                candidate.snapshot.audienceDefinition.consentVersion,
        },
    );

    const eligibleCount = recipients.filter(
        (recipient) => recipient.status === 'eligible',
    ).length;

    if (eligibleCount === 0) {
        throw new Error(QUEUE_CODES.NO_ELIGIBLE_RECIPIENTS);
    }

    const snapshot = await insertCampaignSnapshot(
        connection,
        {
            ...candidate.snapshot,
            estimatedRecipientCount: eligibleCount,
        },
    );

    const counts = await persistPreparedRecipients(
        connection,
        {
            snapshot,
            recipients,
        },
    );

    return {
        campaignId,
        snapshotId: snapshot.id,
        approvedRevision: candidate.snapshot.campaignRevision,
        counts,
        deliveryAuthorized: false,
    };
}

export async function prepareCampaign() {
    // A standalone transaction must not commit snapshots
    // independently of campaign approval and status history.
    throw new Error(QUEUE_CODES.DISABLED);
}

export async function inspectPreparationCandidate(input) {
    return withTransaction(
        async (connection) => {
            const candidate = await buildSnapshotCandidate(
                connection,
                input,
            );

            return {
                campaignId: candidate.campaign.id,
                campaignRevision: candidate.campaign.revision,
                contentHash: candidate.snapshot.contentHash,
                audienceHash: candidate.snapshot.audienceHash,
                audienceType: candidate.snapshot.audienceType,
                persisted: false,
                deliveryAuthorized: false,
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}
