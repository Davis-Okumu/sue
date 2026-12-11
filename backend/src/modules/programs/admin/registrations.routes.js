import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateRegistrationList,
    validateRegistrationOverview,
    validateRegistrationId,
    validateRegistrationPayments,
    validateRegistrationAction,
    validateRegistrationDetails,
} from './registrations.validation.js';

import {
    getRegistrationsOverviewController,
    listRegistrationsController,
    getRegistrationController,
    getRegistrationPaymentsController,
    confirmRegistrationController,
    completeRegistrationController,
    cancelRegistrationController,
} from './registrations.controller.js';

export function createAdminRegistrationsRouter() {
    const router = Router();

    router.use(authenticateAdmin);

    router.use((req, res, next) => {
        res.setHeader(
            'Cache-Control',
            'private, no-store',
        );

        next();
    });

    router.get(
        '/overview',
        validateRegistrationOverview,
        getRegistrationsOverviewController,
    );

    router.get(
        '/',
        validateRegistrationList,
        listRegistrationsController,
    );

    router.get(
        '/:registrationId',
        validateRegistrationId,
        validateRegistrationDetails,
        getRegistrationController,
    );

    router.get(
        '/:registrationId/payments',
        validateRegistrationId,
        validateRegistrationPayments,
        getRegistrationPaymentsController,
    );

    router.patch(
        '/:registrationId/confirm',
        validateRegistrationId,
        validateRegistrationAction,
        confirmRegistrationController,
    );

    router.patch(
        '/:registrationId/complete',
        validateRegistrationId,
        validateRegistrationAction,
        completeRegistrationController,
    );

    router.patch(
        '/:registrationId/cancel',
        validateRegistrationId,
        validateRegistrationAction,
        cancelRegistrationController,
    );

    return router;
}

export const adminRegistrationsRouter =
    createAdminRegistrationsRouter();

export default adminRegistrationsRouter;
