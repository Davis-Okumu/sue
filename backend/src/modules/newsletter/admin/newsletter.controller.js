import { sendOk } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';

import {
    getNewsletterOverview,
    getNewsletterSubscribers,
    getNewsletterSubscriber,
    getNewsletterSubscriberDelivery,
    exportNewsletterSubscribers,
    unsubscribeNewsletterSubscriber,
} from './newsletter.service.js';

export const getNewsletterOverviewController = asyncHandler(
    async (req, res) => {
        const result = await getNewsletterOverview();

        return sendOk(res, result);
    },
);

export const listNewsletterSubscribersController = asyncHandler(
    async (req, res) => {
        const result = await getNewsletterSubscribers(
            req.adminNewsletterInput.query,
        );

        return sendOk(res, result);
    },
);

export const getNewsletterSubscriberController = asyncHandler(
    async (req, res) => {
        const result = await getNewsletterSubscriber(
            req.adminNewsletterInput.params.id,
        );

        return sendOk(res, result);
    },
);

export const getNewsletterDeliveryController = asyncHandler(
    async (req, res) => {
        const result = await getNewsletterSubscriberDelivery(
            req.adminNewsletterInput.params.id,
        );

        return sendOk(res, result);
    },
);

export const exportNewsletterSubscribersController = asyncHandler(
    async (req, res) => {
        const result = await exportNewsletterSubscribers(
            req.adminNewsletterInput.query,
        );

        const date = new Date()
            .toISOString()
            .slice(0, 10);

        res.setHeader(
            'Content-Type',
            'text/csv; charset=utf-8',
        );

        res.setHeader(
            'Content-Disposition',
            `attachment; filename="sue-newsletter-${date}.csv"`,
        );

        res.setHeader(
            'X-Export-Count',
            String(result.count),
        );

        res.setHeader(
            'X-Export-Has-More',
            String(result.hasMore),
        );

        if (result.nextCursor) {
            res.setHeader(
                'X-Export-Next-Cursor',
                result.nextCursor,
            );
        }

        return res.status(200).send(result.csv);
    },
);

export const unsubscribeNewsletterSubscriberController =
    asyncHandler(
        async (req, res) => {
            const result =
                await unsubscribeNewsletterSubscriber(
                    req.adminNewsletterInput.params.id,
                );

            return sendOk(res, result);
        },
    );
