export const ACCOUNT_LIMITS = Object.freeze({
    maximumPage: 10000,
    maximumPageSize: 100,
    defaultPageSize: 25,
    maximumNameLength: 100,
    minimumPasswordLength: 12,
    maximumPasswordBytes: 72,
});

export const ADMIN_STATUSES = Object.freeze([
    'active',
    'inactive',
]);

export const ACCOUNT_EVENTS = Object.freeze({
    PROFILE_UPDATED: 'profile_updated',
    SESSION_REVOKED: 'session_revoked',
    OTHER_SESSIONS_REVOKED: 'other_sessions_revoked',
    ADMINISTRATOR_CREATED: 'administrator_created',
    ADMINISTRATOR_ACTIVATED: 'administrator_activated',
    ADMINISTRATOR_DEACTIVATED: 'administrator_deactivated',
});

export const ACCOUNT_CAPABILITIES = Object.freeze({
    profileManagement: true,
    passwordManagement: true,
    sessionManagement: true,
    administratorManagement: true,
    accountActivity: true,
    roleBasedPermissions: false,
    multiFactorAuthentication: false,
    recoveryCodes: false,
    deviceIdentification: false,
    completeLoginHistory: false,
});
