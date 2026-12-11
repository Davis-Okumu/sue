import {
    getAdminCustomerOverview,
    listAdminCustomers,
    getAdminCustomerDetails,
    listAdminCustomerOrders,
    listAdminCustomerPayments,
    listAdminCustomerRegistrations,
    updateAdminCustomerStatus,
} from './customers.repository.js';

export function getCustomersOverview() {
    return getAdminCustomerOverview();
}

export function getCustomers(options) {
    return listAdminCustomers(options);
}

export function getCustomer(customerId) {
    return getAdminCustomerDetails(customerId);
}

export function getCustomerOrders(
    customerId,
    options,
) {
    return listAdminCustomerOrders(
        customerId,
        options,
    );
}

export function getCustomerPayments(
    customerId,
    options,
) {
    return listAdminCustomerPayments(
        customerId,
        options,
    );
}

export function getCustomerRegistrations(
    customerId,
    options,
) {
    return listAdminCustomerRegistrations(
        customerId,
        options,
    );
}

export async function changeCustomerStatus({
    customerId,
    status,
    expectedStatus,
}) {
    const result =
        await updateAdminCustomerStatus({
            customerId,
            status,
            expectedStatus,
        });

    return {
        ...result,

        accountManagement: {
            accountDeleted: false,

            orderHistoryPreserved: true,

            paymentHistoryPreserved: true,

            programRegistrationsPreserved: true,

            passwordChanged: false,

            marketingPreferencesChanged: false,
        },
    };
}
