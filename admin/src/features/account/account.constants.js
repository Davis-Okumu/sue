export const ACCOUNT_TABS = Object.freeze([
    { id: 'overview', label: 'Overview' },
    { id: 'profile', label: 'My profile' },
    { id: 'security', label: 'Password & security' },
    { id: 'sessions', label: 'Active sessions' },
    { id: 'administrators', label: 'Administrators' },
    { id: 'activity', label: 'Account activity' },
])

export const ACCOUNT_PAGE_SIZES = Object.freeze([
    10, 25, 50, 100,
])

export const ACCOUNT_STATUSES = Object.freeze([
    'active',
    'inactive',
])

export const ACCOUNT_EVENT_LABELS = Object.freeze({
    profile_updated: 'Profile updated',
    session_revoked: 'Session revoked',
    other_sessions_revoked: 'Other sessions revoked',
    administrator_created: 'Administrator created',
    administrator_activated: 'Administrator activated',
    administrator_deactivated: 'Administrator deactivated',
})

export const ACCOUNT_CAPABILITY_LABELS = Object.freeze({
    profileManagement: 'Profile management',
    passwordManagement: 'Password management',
    sessionManagement: 'Session management',
    administratorManagement: 'Administrator management',
    accountActivity: 'Account activity history',
    roleBasedPermissions: 'Granular role permissions',
    multiFactorAuthentication: 'Multi-factor authentication',
    recoveryCodes: 'Recovery codes',
    deviceIdentification: 'Device identification',
    completeLoginHistory: 'Complete login history',
})
