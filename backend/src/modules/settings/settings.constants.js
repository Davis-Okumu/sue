export const SETTINGS_SCHEMA_VERSION = 1;

export const SETTINGS_LIMITS = Object.freeze({
    maximumRevision: 4294967295,
    maximumHistoryPage: 10000,
    maximumHistoryLimit: 100,
    maximumReasonLength: 500,
});

export const SETTINGS_SECTIONS = Object.freeze([
    'general',
    'branding',
    'business',
    'social',
]);

export const SETTINGS_DEFAULTS = Object.freeze({
    general: Object.freeze({
        websiteName: 'SUE',
        websiteDescription: '',
        displayLanguage: 'en',
        displayTimezone: 'Africa/Nairobi',
    }),

    branding: Object.freeze({
        logoUrl: null,
        faviconUrl: null,
        primaryColor: '#37564c',
        accentColor: '#527d69',
    }),

    business: Object.freeze({
        contactEmail: null,
        contactPhone: null,
        businessAddress: '',
        businessHours: '',
    }),

    social: Object.freeze({
        instagram: null,
        facebook: null,
        youtube: null,
        x: null,
        linkedin: null,
        tiktok: null,
    }),
});

export const SETTINGS_DIRECTORY = Object.freeze([
    {
        key: 'general',
        label: 'General',
        description: 'Website identity and display preferences.',
        editable: true,
        owner: 'settings',
    },
    {
        key: 'branding',
        label: 'Branding',
        description: 'Website logos and brand colours.',
        editable: true,
        owner: 'settings',
    },
    {
        key: 'business',
        label: 'Business information',
        description: 'Public business contact information.',
        editable: true,
        owner: 'settings',
    },
    {
        key: 'social',
        label: 'Social media',
        description: 'Public social media profile links.',
        editable: true,
        owner: 'settings',
    },
    {
        key: 'commerce',
        label: 'Commerce',
        editable: false,
        owner: 'commerce modules',
        currency: 'KES',
    },
    {
        key: 'books',
        label: 'Books and inventory',
        editable: false,
        owner: 'books and inventory',
        adminPath: '/books',
    },
    {
        key: 'programs',
        label: 'Programs',
        editable: false,
        owner: 'programs',
        adminPath: '/programs',
    },
    {
        key: 'checkout',
        label: 'Checkout',
        editable: false,
        owner: 'checkout policy',
    },
    {
        key: 'orders',
        label: 'Orders',
        editable: false,
        owner: 'orders',
        adminPath: '/orders',
    },
    {
        key: 'payments',
        label: 'Payments',
        editable: false,
        owner: 'server configuration',
        adminPath: '/payments',
    },
    {
        key: 'delivery',
        label: 'Delivery',
        editable: false,
        owner: 'delivery',
        adminPath: '/delivery',
    },
    {
        key: 'communications',
        label: 'Communications',
        editable: false,
        owner: 'server configuration',
    },
    {
        key: 'newsletter',
        label: 'Newsletter and marketing',
        editable: false,
        owner: 'newsletter',
        adminPath: '/newsletter',
    },
    {
        key: 'seo',
        label: 'SEO',
        editable: false,
        owner: 'content',
        adminPath: '/content',
    },
    {
        key: 'legal',
        label: 'Legal and policies',
        editable: false,
        owner: 'content and consent policies',
        adminPath: '/content',
    },
    {
        key: 'maintenance',
        label: 'Maintenance',
        editable: false,
        owner: 'server configuration',
    },
    {
        key: 'integrations',
        label: 'Integrations',
        editable: false,
        owner: 'server configuration',
    },
    {
        key: 'system',
        label: 'System',
        editable: false,
        owner: 'application infrastructure',
    },
]);

export const SETTINGS_CAPABILITIES = Object.freeze({
    configurationEditing: true,
    configurationHistory: true,

    publicConfigurationIntegrated: true,
    brandingAppliedToStorefront: true,
    contactConfigurationApplied: true,

    currencyEditing: false,
    providerCredentialEditing: false,
    environmentEditing: false,
    maintenanceEditing: false,
    consentPolicyEditing: false,
    operationalFeatureEditing: false,
    providerConnectivityVerified: false,
});
