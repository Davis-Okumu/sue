import {
    getAdminDeliveryOverview,
    listAdminDeliveryMethods,
    findAdminDeliveryMethod,
    createAdminDeliveryMethod,
    updateAdminDeliveryMethod,
    changeAdminDeliveryStatus,
} from './delivery.repository.js';

export async function getDeliveryOverview() {
    return {
        ...await getAdminDeliveryOverview(),

        currency: 'KES',

        methodManagementAvailable: true,

        activationDoesNotVerifyCoverage: true,
    };
}

export async function getDeliveryMethods() {
    return listAdminDeliveryMethods();
}

export async function getDeliveryMethod(id) {
    return findAdminDeliveryMethod(id);
}

export async function createDeliveryMethod(input) {
    return createAdminDeliveryMethod(input);
}

export async function updateDeliveryMethod(id, changes) {
    return updateAdminDeliveryMethod(id, changes);
}

export async function updateDeliveryMethodStatus(id, isActive) {
    return changeAdminDeliveryStatus(id, isActive);
}
