import {
    queryOne,
} from '../../../config/database.js';

import {
    getAdminDeliveryOverview,
} from '../../delivery/admin/delivery.repository.js';

export async function getAdminSettingsOverview() {
    const [content, delivery] = await Promise.all([
        queryOne(
            `
                SELECT
                    COUNT(*) AS total,
                    COALESCE(
                        SUM(status = 'published'),
                        0
                    ) AS published,
                    COALESCE(
                        SUM(status = 'draft'),
                        0
                    ) AS draft
                FROM website_pages
            `,
        ),

        getAdminDeliveryOverview(),
    ]);

    return {
        content: {
            total: Number(content.total),
            published: Number(content.published),
            draft: Number(content.draft),
        },

        delivery,
    };
}
