import {
    getAdminRegistrationOverview,
    listAdminRegistrations,
    getAdminRegistration,
    listAdminRegistrationPayments,
    transitionAdminRegistration,
} from './registrations.repository.js';

export function getRegistrationsOverview(input) {
    return getAdminRegistrationOverview(input);
}

export function listRegistrations(input) {
    return listAdminRegistrations(input);
}

export function getRegistration(registrationId) {
    return getAdminRegistration(registrationId);
}

export function getRegistrationPayments(
    registrationId,
    input,
) {
    return listAdminRegistrationPayments(
        registrationId,
        input,
    );
}

export function confirmRegistration(registrationId) {
    return transitionAdminRegistration(
        registrationId,
        'confirmed',
    );
}

export function completeRegistration(registrationId) {
    return transitionAdminRegistration(
        registrationId,
        'completed',
    );
}

export function cancelRegistration(registrationId) {
    return transitionAdminRegistration(
        registrationId,
        'cancelled',
    );
}
