import { sendOk } from '../../../utils/api-response.js';

import { asyncHandler } from '../../../utils/async-handler.js';

import {
    getRegistrationsOverview,
    listRegistrations,
    getRegistration,
    getRegistrationPayments,
    confirmRegistration,
    completeRegistration,
    cancelRegistration,
} from './registrations.service.js';

function registrationId(req) {
    return req.adminRegistrationParams.registrationId;
}

export const getRegistrationsOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getRegistrationsOverview(
                req.adminRegistrationQuery,
            ),
        );
    },
);

export const listRegistrationsController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await listRegistrations(
                req.adminRegistrationQuery,
            ),
        );
    },
);

export const getRegistrationController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getRegistration(registrationId(req)),
        );
    },
);

export const getRegistrationPaymentsController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getRegistrationPayments(
                registrationId(req),
                req.adminRegistrationQuery,
            ),
        );
    },
);

export const confirmRegistrationController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await confirmRegistration(registrationId(req)),
        );
    },
);

export const completeRegistrationController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await completeRegistration(registrationId(req)),
        );
    },
);

export const cancelRegistrationController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await cancelRegistration(registrationId(req)),
        );
    },
);
