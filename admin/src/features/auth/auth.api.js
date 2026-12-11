import { api } from '../../services/api.js'

const AUTH_PATH = '/auth'

export function loginAdmin(
    { email, password },
    options = {},
) {
    return api.post(
        `${AUTH_PATH}/login`,
        {
            email: email.trim().toLowerCase(),
            password,
        },
        {
            ...options,
            auth: false,
        },
    )
}

export function logoutAdmin(options = {}) {
    return api.post(
        `${AUTH_PATH}/logout`,
        {},
        {
            ...options,
            auth: true,
        },
    )
}

export function getAdminProfile(options = {}) {
    return api.get(
        `${AUTH_PATH}/me`,
        {
            ...options,
            auth: true,
        },
    )
}

export function changeAdminPassword(
    { currentPassword, newPassword },
    options = {},
) {
    return api.patch(
        `${AUTH_PATH}/change-password`,
        {
            currentPassword,
            newPassword,
        },
        {
            ...options,
            auth: true,
        },
    )
}

export const authApi = Object.freeze({
    login: loginAdmin,
    logout: logoutAdmin,
    me: getAdminProfile,
    changePassword: changeAdminPassword,
})

export default authApi
