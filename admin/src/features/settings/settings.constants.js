export const EDITABLE_SECTIONS = Object.freeze([
    'general',
    'branding',
    'business',
    'social',
])

export const SETTINGS_FIELDS = Object.freeze({
    general: [
        {
            key: 'websiteName',
            label: 'Website name',
            required: true,
            maxLength: 150,
        },
        {
            key: 'websiteDescription',
            label: 'Website description',
            type: 'textarea',
            maxLength: 1000,
        },
        {
            key: 'displayLanguage',
            label: 'Display language preference',
            type: 'select',
            options: [
                ['en', 'English'],
                ['sw', 'Kiswahili'],
            ],
            description:
                'This preference does not translate existing content.',
        },
        {
            key: 'displayTimezone',
            label: 'Display timezone',
            required: true,
            maxLength: 64,
            placeholder: 'Africa/Nairobi',
        },
    ],

    branding: [
        {
            key: 'logoUrl',
            label: 'Logo URL or local asset path',
            nullable: true,
            maxLength: 2048,
        },
        {
            key: 'faviconUrl',
            label: 'Favicon URL or local asset path',
            nullable: true,
            maxLength: 2048,
        },
        {
            key: 'primaryColor',
            label: 'Primary colour',
            type: 'color',
        },
        {
            key: 'accentColor',
            label: 'Accent colour',
            type: 'color',
        },
    ],

    business: [
        {
            key: 'contactEmail',
            label: 'Public contact email',
            type: 'email',
            nullable: true,
            maxLength: 254,
        },
        {
            key: 'contactPhone',
            label: 'Public telephone number',
            type: 'tel',
            nullable: true,
            maxLength: 26,
        },
        {
            key: 'businessAddress',
            label: 'Public business address',
            type: 'textarea',
            maxLength: 1000,
        },
        {
            key: 'businessHours',
            label: 'Business hours',
            type: 'textarea',
            maxLength: 1000,
        },
    ],

    social: [
        ['instagram', 'Instagram'],
        ['facebook', 'Facebook'],
        ['youtube', 'YouTube'],
        ['x', 'X / Twitter'],
        ['linkedin', 'LinkedIn'],
        ['tiktok', 'TikTok'],
    ].map(([key, label]) => ({
        key,
        label,
        type: 'url',
        nullable: true,
        maxLength: 2048,
        placeholder: 'https://',
    })),
})

export const SETTINGS_LABELS = Object.freeze({
    general: 'General',
    branding: 'Branding',
    business: 'Business information',
    social: 'Social media',
})

export const SETTINGS_PAGE_SIZES = [10, 25, 50, 100]

export const SETTINGS_NAVIGATION = Object.freeze([
    { key: 'overview', label: 'Overview' },
    ...EDITABLE_SECTIONS.map((key) => ({
        key,
        label: SETTINGS_LABELS[key],
    })),
    { key: 'directory', label: 'Business configuration' },
    { key: 'history', label: 'Change history' },
])
