import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    validateCustomerId,
    validateCustomerList,
    validateCustomerHistory,
    validateCustomerOverview,
    validateCustomerStatus,
} from './customers.validation.js';

import {
    getCustomersOverview,
    getCustomers,
    getCustomer,
    getCustomerOrders,
    getCustomerPayments,
    getCustomerRegistrations,
    changeCustomerStatus,
} from './customers.service.js';

export const getCustomersOverviewController =
    asyncHandler(async (req, res) => {
        validateCustomerOverview(req.query);

        return sendOk(
            res,
            await getCustomersOverview(),
        );
    });

export const listCustomersController =
    asyncHandler(async (req, res) => {
        const options =
            validateCustomerList(req.query);

        return sendOk(
            res,
            await getCustomers(options),
        );
    });

export const getCustomerController =
    asyncHandler(async (req, res) => {
        const customerId =
            validateCustomerId(
                req.params.customerId,
            );

        validateCustomerOverview(req.query);

        return sendOk(
            res,
            await getCustomer(customerId),
        );
    });

export const getCustomerOrdersController =
    asyncHandler(async (req, res) => {
        const customerId =
            validateCustomerId(
                req.params.customerId,
            );

        const options =
            validateCustomerHistory(req.query);

        return sendOk(
            res,
            await getCustomerOrders(
                customerId,
                options,
            ),
        );
    });

export const getCustomerPaymentsController =
    asyncHandler(async (req, res) => {
        const customerId =
            validateCustomerId(
                req.params.customerId,
            );

        const options =
            validateCustomerHistory(req.query);

        return sendOk(
            res,
            await getCustomerPayments(
                customerId,
                options,
            ),
        );
    });

export const getCustomerRegistrationsController =
    asyncHandler(async (req, res) => {
        const customerId =
            validateCustomerId(
                req.params.customerId,
            );

        const options =
            validateCustomerHistory(req.query);

        return sendOk(
            res,
            await getCustomerRegistrations(
                customerId,
                options,
            ),
        );
    });

export const updateCustomerStatusController =
    asyncHandler(async (req, res) => {
        const customerId =
            validateCustomerId(
                req.params.customerId,
            );

        validateCustomerOverview(req.query);

        const input =
            validateCustomerStatus(req.body);

        return sendOk(
            res,
            await changeCustomerStatus({
                customerId,
                ...input,
            }),
        );
    });
