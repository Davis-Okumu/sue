import { ApiError } from '../../../utils/api-error.js';

import * as repository from './support.repository.js';

const resources = new Set([
    'messages',
    'faqs',
    'categories',
    'articles',
]);

function requireResource(resource) {
    if (!resources.has(resource)) {
        throw new ApiError(
            500,
            'Invalid support resource.',
            { code: 'ADMIN_SUPPORT_RESOURCE_INVALID' },
        );
    }

    return resource;
}

function requireEditableResource(resource) {
    requireResource(resource);

    if (resource === 'messages') {
        throw new ApiError(
            409,
            'Original customer enquiries are protected.',
            { code: 'ADMIN_SUPPORT_MESSAGE_PROTECTED' },
        );
    }

    return resource;
}

export async function getSupportOverview() {
    return repository.getOverview();
}

export async function listSupportRecords(
    resource,
    query,
) {
    return repository.listRecords(
        requireResource(resource),
        query,
    );
}

export async function getSupportRecord(
    resource,
    id,
) {
    return repository.getRecord(
        requireResource(resource),
        id,
    );
}

export async function createSupportRecord(
    resource,
    data,
) {
    return repository.createRecord(
        requireEditableResource(resource),
        data,
    );
}

export async function updateSupportRecord(
    resource,
    id,
    changes,
) {
    return repository.updateRecord(
        requireEditableResource(resource),
        id,
        changes,
    );
}

export async function removeSupportRecord(
    resource,
    id,
) {
    return repository.deleteRecord(
        requireEditableResource(resource),
        id,
    );
}

export async function changeMessageStatus(
    id,
    data,
) {
    return repository.updateMessageStatus(
        id,
        data,
    );
}

export async function changeArticleStatus(
    id,
    data,
) {
    return repository.updateRecord(
        'articles',
        id,
        { status: data.status },
    );
}
