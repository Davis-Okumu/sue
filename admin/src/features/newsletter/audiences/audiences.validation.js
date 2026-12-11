import {
    assertMarketingId,
} from '../marketing/marketing.utils.js';

import {
    metadataPayload,
    requiredText,
    revisionPayload,
} from '../marketing/marketing.forms.js';

export const DATE_FIELDS = [
    'subscribedAt',
    'createdAt',
    'consentAcceptedAt',
];

export const VERSION_FIELDS = [
    'consentVersion',
    'privacyPolicyVersion',
];

export function createSegmentForm(record = null) {
    return {
        name: record?.name ?? '',
        slug: record?.slug ?? '',
        description: record?.description ?? '',
        segmentType: record?.segmentType ?? 'static',
        rules: record?.rules ?? {
            match: 'all',
            conditions: [],
        },
    };
}

export function normalizeRules(rules) {
    if (!['all', 'any'].includes(rules?.match)) {
        throw new Error('Invalid rule matching mode.');
    }

    if (!Array.isArray(rules.conditions)
        || rules.conditions.length > 20) {
        throw new Error('A maximum of 20 conditions is allowed.');
    }

    return {
        match: rules.match,

        conditions: rules.conditions.map(condition => {
            const { field, operator } = condition;

            if (DATE_FIELDS.includes(field)) {
                if (!['onOrAfter', 'before'].includes(operator)) {
                    throw new Error('Invalid date operator.');
                }

                const value = String(condition.value ?? '');

                if (!/^\d{4}-\d{2}-\d{2}T.*Z$/u.test(value)) {
                    throw new Error('Enter a UTC date and time.');
                }

                const date = new Date(value);

                if (!Number.isFinite(date.getTime())) {
                    throw new Error('Invalid condition date.');
                }

                return {
                    field,
                    operator,
                    value: date.toISOString(),
                };
            }

            if (!VERSION_FIELDS.includes(field)) {
                throw new Error('Invalid condition field.');
            }

            if (operator === 'equals') {
                return {
                    field,
                    operator,
                    value: requiredText(
                        condition.value, 50, 'Version',
                    ),
                };
            }

            if (operator === 'in') {
                const values = Array.isArray(condition.value)
                    ? condition.value
                    : String(condition.value ?? '').split(',');

                const normalized = values.map(value =>
                    requiredText(value, 50, 'Version'),
                );

                if (!normalized.length || normalized.length > 20) {
                    throw new Error('Enter 1-20 version identifiers.');
                }

                return {
                    field,
                    operator,
                    value: normalized,
                };
            }

            throw new Error('Invalid version operator.');
        }),
    };
}

export function buildSegmentPayload(form, record = null) {
    const segmentType = record?.segmentType ?? form.segmentType;

    if (!['static', 'dynamic'].includes(segmentType)) {
        throw new Error('Invalid segment type.');
    }

    const rules = segmentType === 'dynamic'
        ? normalizeRules(form.rules)
        : null;

    if (record?.status === 'active'
        && rules
        && rules.conditions.length === 0) {
        throw new Error('Active dynamic segments require conditions.');
    }

    const payload = {
        ...metadataPayload(form),
        rules,
    };

    return record
        ? {
            ...payload,
            ...revisionPayload(record.revision),
        }
        : {
            ...payload,
            segmentType,
        };
}

export function buildMembershipPayload(revision, input) {
    const ids = String(input ?? '')
        .split(/[\s,]+/u)
        .filter(Boolean)
        .map(assertMarketingId);

    if (ids.length < 1 || ids.length > 100) {
        throw new Error('Enter between 1 and 100 subscriber IDs.');
    }

    if (new Set(ids).size !== ids.length) {
        throw new Error('Duplicate subscriber IDs are not allowed.');
    }

    return {
        ...revisionPayload(revision),
        subscriberIds: ids,
    };
}