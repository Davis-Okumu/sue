import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

const metadataColumns = `
    id,
    page_key,
    title,
    seo_title,
    seo_description,
    og_image,
    version,
    effective_date,
    status,
    published_at,
    created_at,
    updated_at
`;

function mapPage(row) {
    if (!row) {
        return null;
    }

    return {
        id: String(row.id),
        pageKey: row.page_key,
        title: row.title,
        seoTitle: row.seo_title,
        seoDescription: row.seo_description,
        ogImage: row.og_image,
        version: row.version,
        effectiveDate: row.effective_date,
        status: row.status,
        publishedAt: row.published_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,

        structuralEditingAvailable: false,
        publicationEditingAvailable: false,
    };
}

export async function listAdminContentPages() {
    const rows = await queryMany(
        `
            SELECT ${metadataColumns}
            FROM website_pages
            ORDER BY page_key ASC
        `,
    );

    return {
        items: rows.map(mapPage),
    };
}

export async function findAdminContentPage(pageKey) {
    const row = await queryOne(
        `
            SELECT ${metadataColumns}
            FROM website_pages
            WHERE page_key = ?
        `,
        [pageKey],
    );

    return mapPage(row);
}

export async function updateAdminContentPage(
    pageKey,
    changes,
) {
    return withTransaction(async (transaction) => {
        const current = await transaction.queryOne(
            `
                SELECT ${metadataColumns}
                FROM website_pages
                WHERE page_key = ?
                FOR UPDATE
            `,
            [pageKey],
        );

        if (!current) {
            throw ApiError.notFound(
                'Website page not found.',
                'ADMIN_CONTENT_PAGE_NOT_FOUND',
            );
        }

        const columns = {
            title: 'title',
            seoTitle: 'seo_title',
            seoDescription: 'seo_description',
            ogImage: 'og_image',
        };

        const assignments = [];
        const parameters = [];

        for (const [key, column] of Object.entries(columns)) {
            if (Object.hasOwn(changes, key)) {
                assignments.push(`${column} = ?`);
                parameters.push(changes[key]);
            }
        }

        if (assignments.length > 0) {
            parameters.push(pageKey);

            await transaction.execute(
                `
                    UPDATE website_pages
                    SET ${assignments.join(', ')}
                    WHERE page_key = ?
                `,
                parameters,
            );
        }

        const updated = await transaction.queryOne(
            `
                SELECT ${metadataColumns}
                FROM website_pages
                WHERE page_key = ?
            `,
            [pageKey],
        );

        return mapPage(updated);
    });
}
