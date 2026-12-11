import {
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    NEWSLETTER_CONSENT_POLICY,
} from '../newsletter.repository.js';

import {
    isUnsignedId,
    hashContent,
} from '../shared/newsletter.security.js';

import {
    ELIGIBILITY_POLICY_VERSION,
} from '../shared/newsletter.constants.js';

import {
    audienceRulesSchema,
} from './audiences.validation.js';

import * as repository from './audiences.repository.js';

function conflict(message) {
    return new ApiError(409, message);
}

function requireAdmin(value) {
    if (!isUnsignedId(value)) {
        throw new ApiError(
            401,
            'Administrator authentication required.',
        );
    }

    return String(value);
}

function currentConsentVersion() {
    const version = NEWSLETTER_CONSENT_POLICY.VERSION;

    if (
        typeof version !== 'string'
        || !version.trim()
    ) {
        throw conflict(
            'The newsletter consent policy is unavailable.',
        );
    }

    return version;
}

async function requireSegment(id) {
    const segment = await repository.findSegment(id);

    if (!segment) {
        throw new ApiError(
            404,
            'Newsletter audience segment not found.',
        );
    }

    return segment;
}

async function requireLockedSegment(
    connection,
    id,
    expectedRevision,
) {
    const segment = await repository.lockSegment(
        connection,
        id,
    );

    if (!segment) {
        throw new ApiError(
            404,
            'Newsletter audience segment not found.',
        );
    }

    if (segment.revision !== expectedRevision) {
        throw conflict(
            'The segment has changed. Refresh and retry.',
        );
    }

    if (segment.status === 'archived') {
        throw conflict(
            'Archived segments cannot be modified.',
        );
    }

    return segment;
}

function validateRules(segmentType, rules, active = false) {
    if (segmentType === 'static') {
        if (rules !== null) {
            throw conflict(
                'Static segments cannot contain dynamic rules.',
            );
        }

        return;
    }

    if (segmentType !== 'dynamic') {
        throw conflict('Unsupported segment type.');
    }

    const parsed = audienceRulesSchema.safeParse(rules);

    if (!parsed.success) {
        throw conflict('Invalid dynamic audience rules.');
    }

    if (active && parsed.data.conditions.length === 0) {
        throw conflict(
            'Active dynamic segments require at least one condition.',
        );
    }
}

export const listSegments = repository.listSegments;

export async function getSegment(id) {
    const segment = await requireSegment(id);

    return {
        ...segment,

        capabilities: {
            canEdit: segment.status !== 'archived',

            canActivate: segment.status === 'draft',

            canArchive: segment.status !== 'archived',

            canDelete: segment.status === 'draft',

            canManageMembers:
                segment.segmentType === 'static'
                && segment.status !== 'archived',
        },
    };
}

export async function createSegment(input, actor) {
    const adminId = requireAdmin(actor);

    validateRules(
        input.segmentType,
        input.rules,
    );

    const id = await withTransaction(
        async (connection) => repository.insertSegment(
            connection,
            input,
            adminId,
        ),
    );

    return getSegment(id);
}

export async function updateSegment(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        const segment = await requireLockedSegment(
            connection,
            id,
            input.expectedRevision,
        );

        const rules = input.rules === undefined
            ? segment.rules
            : input.rules;

        validateRules(
            segment.segmentType,
            rules,
            segment.status === 'active',
        );

        const updated = await repository.updateSegment(
            connection,
            segment,
            {
                name: input.name ?? segment.name,
                slug: input.slug ?? segment.slug,

                description: input.description === undefined
                    ? segment.description
                    : input.description,

                rules,
            },
            adminId,
        );

        if (!updated) {
            throw conflict('The segment could not be updated.');
        }
    });

    return getSegment(id);
}

export async function activateSegment(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        const segment = await requireLockedSegment(
            connection,
            id,
            input.expectedRevision,
        );

        if (segment.status !== 'draft') {
            throw conflict(
                'Only draft segments can be activated.',
            );
        }

        validateRules(
            segment.segmentType,
            segment.rules,
            true,
        );

        const updated = await repository.activateSegment(
            connection,
            segment,
            adminId,
        );

        if (!updated) {
            throw conflict('The segment could not be activated.');
        }
    });

    return getSegment(id);
}

export async function archiveSegment(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        const segment = await requireLockedSegment(
            connection,
            id,
            input.expectedRevision,
        );

        const updated = await repository.archiveSegment(
            connection,
            segment,
            adminId,
        );

        if (!updated) {
            throw conflict('The segment could not be archived.');
        }
    });

    return getSegment(id);
}

export async function deleteSegment(id, input, actor) {
    requireAdmin(actor);

    return withTransaction(async (connection) => {
        const segment = await requireLockedSegment(
            connection,
            id,
            input.expectedRevision,
        );

        if (segment.status !== 'draft') {
            throw conflict(
                'Only unused draft segments can be deleted.',
            );
        }

        const deleted = await repository.deleteDraftSegment(
            connection,
            segment,
        );

        if (!deleted) {
            throw conflict(
                'The segment has campaign references or could not be deleted.',
            );
        }

        return {
            id,
            deleted: true,
        };
    });
}

export async function listMembers(id, filters) {
    const segment = await requireSegment(id);

    if (segment.segmentType !== 'static') {
        throw conflict(
            'Dynamic segments do not have explicit membership.',
        );
    }

    return repository.listMembers(id, filters);
}

async function changeMembers(id, input, actor, operation) {
    const adminId = requireAdmin(actor);

    const changed = await withTransaction(
        async (connection) => {
            const segment = await requireLockedSegment(
                connection,
                id,
                input.expectedRevision,
            );

            if (segment.segmentType !== 'static') {
                throw conflict(
                    'Only static segment membership can be modified.',
                );
            }

            let count;

            if (operation === 'add') {
                const existing = await repository.lockSubscribers(
                    connection,
                    input.subscriberIds,
                );

                if (existing.length !== input.subscriberIds.length) {
                    throw conflict(
                        'One or more subscriber records do not exist.',
                    );
                }

                count = await repository.addMembers(
                    connection,
                    id,
                    input.subscriberIds,
                    adminId,
                );
            } else {
                count = await repository.removeMembers(
                    connection,
                    id,
                    input.subscriberIds,
                );
            }

            if (count > 0) {
                const updated = await repository.incrementRevision(
                    connection,
                    segment,
                    adminId,
                );

                if (!updated) {
                    throw conflict(
                        'The segment revision could not be updated.',
                    );
                }
            }

            return count;
        },
    );

    return {
        segment: await getSegment(id),
        changedCount: changed,
        requestedCount: input.subscriberIds.length,

        // Membership never establishes marketing consent.
        consentModified: false,
    };
}

export async function addMembers(id, input, actor) {
    return changeMembers(id, input, actor, 'add');
}

export async function removeMembers(id, input, actor) {
    return changeMembers(id, input, actor, 'remove');
}

export async function previewAudience(input) {
    return withTransaction(async (connection) => {
        let segment = null;

        if (input.audienceType === 'segment') {
            segment = await repository.lockSegment(
                connection,
                input.segmentId,
            );

            if (!segment) {
                throw new ApiError(
                    404,
                    'Newsletter audience segment not found.',
                );
            }

            if (segment.status === 'archived') {
                throw conflict(
                    'Archived segments cannot be selected.',
                );
            }

            validateRules(
                segment.segmentType,
                segment.rules,
                segment.status === 'active',
            );
        }

        const consentVersion = currentConsentVersion();

        const counts = await repository.previewAudience(
            connection,
            segment,
            consentVersion,
        );

        const definition = {
            schemaVersion: 1,

            audienceType: input.audienceType,

            segmentId: segment?.id ?? null,

            segmentRevision: segment?.revision ?? null,

            segmentType: segment?.segmentType ?? null,

            rules: segment?.rules ?? null,

            consentVersion,

            eligibilityPolicyVersion:
                ELIGIBILITY_POLICY_VERSION,
        };

        return {
            ...counts,

            definition,

            definitionHash: hashContent(definition),

            segmentStatus: segment?.status ?? null,

            previewOnly: true,

            recipientSnapshotCreated: false,

            recipientPreparationEnabled: false,

            deliveryReady: false,
        };
    });
}

export async function prepareCampaignRecipients() {
    // Recipient preparation must freeze the audience and
    // persist recipients in the campaign approval transaction.
    //
    // Address-level suppression checks and immutable campaign
    // snapshot integration must be available first.

    throw conflict(
        'Campaign recipient preparation is not yet enabled.',
    );
}
