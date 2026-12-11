import { ApiError } from '../../../utils/api-error.js';

import {
    invalidateContentPageCache,
} from '../content.service.js';

import {
    listAdminContentPages,
    findAdminContentPage,
    updateAdminContentPage,
} from './content.repository.js';

export async function getContentPages() {
    return listAdminContentPages();
}

export async function getContentPage(pageKey) {
    const page = await findAdminContentPage(pageKey);

    if (!page) {
        throw ApiError.notFound(
            'Website page not found.',
            'ADMIN_CONTENT_PAGE_NOT_FOUND',
        );
    }

    return page;
}

export async function updateContentPage(pageKey, changes) {
    const page = await updateAdminContentPage(
        pageKey,
        changes,
    );

    invalidateContentPageCache(pageKey);

    return page;
}

export function rejectContentPublicationChange() {
    throw new ApiError(
        409,
        'Publication changes require page-specific content validation.',
        {
            code: 'ADMIN_CONTENT_PUBLICATION_NOT_ENABLED',
        },
    );
}
