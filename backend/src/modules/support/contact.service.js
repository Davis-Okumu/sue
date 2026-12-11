import {
    ApiError,
} from '../../utils/api-error.js';

import {
    supportConfig,
    contentConfig,
} from '../../config/env.js';

import {
    getVisitorContext,
    getOptionalCustomerId,
    isGuestVisitor,
    isCustomerVisitor,
} from '../../middleware/optional-auth.js';

import {
    getPageDocument,
    getLegalPageDocument,
} from '../content/content.service.js';

import * as supportRepository
    from './support.repository.js';

import * as supportValidation
    from './support.validation.js';

import * as supportService
    from './support.service.js';


/* =========================================================
   1. CONTACT SERVICE OPERATIONS
========================================================= */

export const CONTACT_SERVICE_OPERATIONS = Object.freeze({
    CONFIGURATION:
        'getContactConfiguration',

    CATEGORIES:
        'getContactCategories',

    CHANNELS:
        'getSupportChannels',

    SUBMIT:
        'submitContactMessage',
});


/* =========================================================
   2. CONTACT SERVICE LIMITS
========================================================= */

export const CONTACT_SERVICE_LIMITS = Object.freeze({
    MAX_IDENTIFIER_LENGTH: 128,

    MAX_FIRST_NAME_LENGTH: 80,

    MAX_LAST_NAME_LENGTH: 80,

    MAX_NAME_LENGTH: 255,

    MAX_EMAIL_LENGTH: 254,

    MAX_PHONE_LENGTH: 30,

    MAX_CATEGORY_LENGTH: 150,

    MAX_SUBJECT_LENGTH: 150,

    MAX_MESSAGE_LENGTH: 3000,

    MAX_PRIVACY_VERSION_LENGTH: 50,

    MAX_TITLE_LENGTH: 200,

    MAX_DESCRIPTION_LENGTH: 2000,

    MAX_LABEL_LENGTH: 100,

    MAX_PLACEHOLDER_LENGTH: 200,

    MAX_CATEGORY_DESCRIPTION_LENGTH: 500,

    MAX_CHANNEL_DESCRIPTION_LENGTH: 1000,

    MAX_CHANNEL_TYPE_LENGTH: 40,

    MAX_ICON_LENGTH: 50,

    MAX_CATEGORIES: 100,

    MAX_CHANNELS: 100,
});


/* =========================================================
   3. CONTACT SERVICE ERROR CODES
========================================================= */

export const CONTACT_SERVICE_ERROR_CODES = Object.freeze({
    SUPPORT_DISABLED:
        'SUPPORT_DISABLED',

    CONTACT_DISABLED:
        'CONTACT_SERVICE_DISABLED',

    SUBMISSION_DISABLED:
        'CONTACT_SUBMISSION_DISABLED',

    CONFIGURATION_UNAVAILABLE:
        'CONTACT_CONFIGURATION_UNAVAILABLE',

    CONFIGURATION_INVALID:
        'CONTACT_CONFIGURATION_INVALID',

    CATEGORY_INVALID:
        'INVALID_CONTACT_CATEGORY',

    CATEGORY_UNAVAILABLE:
        'CONTACT_CATEGORY_UNAVAILABLE',

    FIELD_INVALID:
        'INVALID_CONTACT_FIELD',

    SUBMISSION_INVALID:
        'INVALID_CONTACT_SUBMISSION',

    PRIVACY_CONSENT_REQUIRED:
        'CONTACT_PRIVACY_CONSENT_REQUIRED',

    PRIVACY_VERSION_REQUIRED:
        'CONTACT_PRIVACY_VERSION_REQUIRED',

    PRIVACY_VERSION_MISMATCH:
        'CONTACT_PRIVACY_VERSION_MISMATCH',

    PRIVACY_POLICY_UNAVAILABLE:
        'CONTACT_PRIVACY_POLICY_UNAVAILABLE',

    VISITOR_INVALID:
        'INVALID_CONTACT_VISITOR',

    PERSISTENCE_FAILED:
        'CONTACT_MESSAGE_PERSISTENCE_FAILED',

    RESPONSE_INVALID:
        'INVALID_CONTACT_RESPONSE',

    INTEGRATION_UNAVAILABLE:
        'CONTACT_INTEGRATION_UNAVAILABLE',
});


/* =========================================================
   4. CONTACT FIELD DEFAULTS

   Limits follow the stricter frontend
   ContactPage requirements where applicable.
========================================================= */

export const CONTACT_FIELD_DEFAULTS = Object.freeze({
    firstName: Object.freeze({
        enabled: true,
        required: true,
        maxLength: 80,
        label: 'First Name',
        placeholder: 'First name',
    }),

    lastName: Object.freeze({
        enabled: true,
        required: true,
        maxLength: 80,
        label: 'Last Name',
        placeholder: 'Last name',
    }),

    email: Object.freeze({
        enabled: true,
        required: true,
        maxLength: 254,
        label: 'Email Address',
        placeholder: 'Email address',
    }),

    phone: Object.freeze({
        enabled: true,
        required: false,
        maxLength: 30,
        label: 'Phone Number',
        placeholder: 'Phone number',
    }),

    subject: Object.freeze({
        enabled: true,
        required: true,
        maxLength: 200,
        label: 'Subject',
        placeholder: 'Enquiry subject',
    }),

    message: Object.freeze({
        enabled: true,
        required: true,
        maxLength: 3000,
        label: 'Message',
        placeholder: 'Enter your message',
    }),
});


/* =========================================================
   5. INTERNAL CONSTANTS
========================================================= */

const REQUIRED_CONTACT_FIELDS = Object.freeze([
    'firstName',
    'lastName',
    'email',
    'subject',
    'message',
]);


const CONTACT_IDENTIFIER_PATTERN =
    /^[a-zA-Z0-9_-]{1,128}$/u;


const UNSIGNED_BIGINT_PATTERN =
    /^[1-9][0-9]{0,19}$/u;


const MAX_UNSIGNED_BIGINT =
    18446744073709551615n;


const EMAIL_PATTERN =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;


const PHONE_PATTERN =
    /^\+?[0-9().\s-]+$/u;


const SINGLE_LINE_CONTROL_PATTERN =
    /[\u0000-\u001f\u007f]/u;


const MULTILINE_CONTROL_PATTERN =
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;


const PRIVACY_POLICY_PAGE_KEY =
    'privacy-policy';


const PRIVACY_POLICY_PATH =
    '/privacy-policy';


/* =========================================================
   6. GENERATED MODULE INTEGRATION CONTRACT

   Reconcile these method names against
   the saved repository and validation files
   before final route registration.
========================================================= */

export const CONTACT_INTEGRATION_CONTRACT =
    Object.freeze({
        repository: Object.freeze({
            CREATE_MESSAGE:
                'createContactMessage',
        }),

        validation: Object.freeze({
            CONFIGURATION:
                'toContactConfigurationInput',

            CATEGORIES:
                'toContactCategoriesInput',

            CHANNELS:
                'toSupportChannelsInput',

            SUBMIT:
                'toContactSubmissionInput',
        }),

        support: Object.freeze({
            SERIALIZE_RESPONSE:
                'serializeSupportResponse',

            SERIALIZE_ACTION:
                'serializeSupportAction',
        }),
    });


/* =========================================================
   7. CONTACT SERVICE ERROR
========================================================= */

export class ContactServiceError extends ApiError {
    constructor(
        statusCode,

        message,

        code =
        CONTACT_SERVICE_ERROR_CODES
            .RESPONSE_INVALID,

        details = null,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational: true,

                expose: statusCode < 500,
            },
        );

        this.name = 'ContactServiceError';
    }
}


/* =========================================================
   8. ERROR FACTORIES
========================================================= */

function createIntegrationError(name) {
    return new ContactServiceError(
        503,

        `The ${name} integration is unavailable.`,

        CONTACT_SERVICE_ERROR_CODES
            .INTEGRATION_UNAVAILABLE,
    );
}


function createConfigurationError() {
    return new ContactServiceError(
        503,

        'The contact form configuration is unavailable.',

        CONTACT_SERVICE_ERROR_CODES
            .CONFIGURATION_UNAVAILABLE,
    );
}


function createInvalidConfigurationError() {
    return new ContactServiceError(
        503,

        'The published contact configuration is invalid.',

        CONTACT_SERVICE_ERROR_CODES
            .CONFIGURATION_INVALID,
    );
}


function createInvalidFieldError(field) {
    return new ContactServiceError(
        422,

        `The ${field} field is invalid.`,

        CONTACT_SERVICE_ERROR_CODES
            .FIELD_INVALID,

        {
            field,
        },
    );
}


function createPrivacyPolicyUnavailableError() {
    return new ContactServiceError(
        503,

        'The current privacy policy is unavailable.',

        CONTACT_SERVICE_ERROR_CODES
            .PRIVACY_POLICY_UNAVAILABLE,
    );
}


/* =========================================================
   9. OBJECT HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null

        || typeof value !== 'object'

        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype

        || prototype === null
    );
}


function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,

        property,
    );
}


/* =========================================================
   10. INTEGRATION RESOLUTION
========================================================= */

function requireIntegrationMethod(
    integration,

    methodName,

    integrationName,
) {
    const method =
        integration[methodName];

    if (typeof method !== 'function') {
        throw createIntegrationError(
            integrationName,
        );
    }

    return method;
}


function requireRepositoryMethod(methodName) {
    return requireIntegrationMethod(
        supportRepository,

        methodName,

        'contact repository',
    );
}


function requireValidationMethod(methodName) {
    return requireIntegrationMethod(
        supportValidation,

        methodName,

        'contact validation',
    );
}


function requireSupportServiceMethod(methodName) {
    return requireIntegrationMethod(
        supportService,

        methodName,

        'support service',
    );
}


/* =========================================================
   11. FEATURE GUARDS
========================================================= */

export function assertSupportEnabled() {
    if (supportConfig.enabled !== true) {
        throw new ContactServiceError(
            503,

            'The support service is unavailable.',

            CONTACT_SERVICE_ERROR_CODES
                .SUPPORT_DISABLED,
        );
    }

    return true;
}


export function assertContactServiceEnabled() {
    assertSupportEnabled();

    if (supportConfig.contactEnabled !== true) {
        throw new ContactServiceError(
            503,

            'The contact service is unavailable.',

            CONTACT_SERVICE_ERROR_CODES
                .CONTACT_DISABLED,
        );
    }

    return true;
}


export function assertContactSubmissionEnabled() {
    assertContactServiceEnabled();

    if (
        supportConfig.contactSubmissionEnabled
        !== true
    ) {
        throw new ContactServiceError(
            503,

            'Online enquiry submission is unavailable.',

            CONTACT_SERVICE_ERROR_CODES
                .SUBMISSION_DISABLED,
        );
    }

    return true;
}


function assertContentAvailable() {
    if (contentConfig.enabled !== true) {
        throw createConfigurationError();
    }

    return true;
}


/* =========================================================
   12. PUBLICATION FLAGS
========================================================= */

export function getContactPublicationFlags() {
    return {
        status: 'published',

        published: true,

        enabled: true,

        visible: true,

        isMock: false,

        isPreview: false,
    };
}


/* =========================================================
   13. PUBLICATION ENFORCEMENT
========================================================= */

export function isPublicContactContent(
    value,

    {
        requirePublication = false,
    } = {},
) {
    if (!isPlainObject(value)) {
        return false;
    }

    const positiveFlags = [
        'enabled',

        'visible',

        'published',

        'isActive',

        'isPublished',

        'isVisible',

        'is_active',

        'is_published',

        'is_visible',
    ];

    const negativeFlags = [
        'hidden',

        'isHidden',

        'isDraft',

        'isMock',

        'isPreview',

        'is_hidden',

        'is_draft',

        'is_mock',

        'is_preview',
    ];

    for (const flag of positiveFlags) {
        if (
            hasOwn(value, flag)

            && value[flag] !== true

            && value[flag] !== 1
        ) {
            return false;
        }
    }

    for (const flag of negativeFlags) {
        if (
            hasOwn(value, flag)

            && value[flag] !== false

            && value[flag] !== 0
        ) {
            return false;
        }
    }

    if (hasOwn(value, 'status')) {
        if (
            ![
                'published',

                'active',
            ].includes(value.status)
        ) {
            return false;
        }
    }

    if (
        requirePublication

        && (
            value.status !== 'published'

            || value.published !== true
        )
    ) {
        return false;
    }

    if (
        value.publishedAt !== undefined

        && value.publishedAt !== null
    ) {
        const timestamp =
            Date.parse(value.publishedAt);

        if (
            !Number.isFinite(timestamp)

            || timestamp > Date.now()
        ) {
            return false;
        }
    }

    return true;
}


/* =========================================================
   14. SERVICE OPTIONS
========================================================= */

export function normalizeContactServiceOptions(
    options = {},
) {
    if (!isPlainObject(options)) {
        throw new ContactServiceError(
            422,

            'The contact service options are invalid.',

            CONTACT_SERVICE_ERROR_CODES
                .SUBMISSION_INVALID,
        );
    }

    for (const key of Reflect.ownKeys(options)) {
        if (key !== 'refresh') {
            throw new ContactServiceError(
                422,

                'Unsupported contact service options were supplied.',

                CONTACT_SERVICE_ERROR_CODES
                    .SUBMISSION_INVALID,
            );
        }
    }

    if (
        options.refresh !== undefined

        && typeof options.refresh !== 'boolean'
    ) {
        throw new ContactServiceError(
            422,

            'The refresh option is invalid.',

            CONTACT_SERVICE_ERROR_CODES
                .SUBMISSION_INVALID,
        );
    }

    return Object.freeze({
        refresh:
            options.refresh === true,
    });
}


/* =========================================================
   15. PUBLIC TEXT NORMALIZATION
========================================================= */

function normalizePublicText(
    value,

    maximumLength,

    fallback = '',
) {
    if (typeof value !== 'string') {
        return fallback;
    }

    const normalized =
        value
            .replace(
                MULTILINE_CONTROL_PATTERN,

                '',
            );

    /*
     * The pattern above is non-global.
     * Remove any remaining prohibited
     * control characters explicitly.
     */

    const cleaned =
        normalized
            .replace(
                /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu,

                '',
            )
            .trim()
            .slice(0, maximumLength);

    return cleaned || fallback;
}


/* =========================================================
   16. IDENTIFIER NORMALIZATION
========================================================= */

export function normalizeContactIdentifier(value) {
    if (
        typeof value !== 'string'

        && !(
            typeof value === 'number'

            && Number.isSafeInteger(value)
        )
    ) {
        return null;
    }

    const identifier =
        String(value).trim();

    return CONTACT_IDENTIFIER_PATTERN.test(
        identifier,
    )

        ? identifier

        : null;
}


/* =========================================================
   17. CUSTOMER IDENTIFIER NORMALIZATION
========================================================= */

function normalizeCustomerIdentifier(value) {
    let normalized;

    if (typeof value === 'string') {
        normalized =
            value.trim();
    } else if (
        typeof value === 'number'

        && Number.isSafeInteger(value)

        && value > 0
    ) {
        normalized =
            String(value);
    } else if (
        typeof value === 'bigint'

        && value > 0n
    ) {
        normalized =
            value.toString();
    } else {
        return null;
    }

    if (
        !UNSIGNED_BIGINT_PATTERN.test(
            normalized,
        )

        || BigInt(normalized)
        > MAX_UNSIGNED_BIGINT
    ) {
        return null;
    }

    return normalized;
}


/* =========================================================
   18. SORT ORDER NORMALIZATION
========================================================= */

function normalizeSortOrder(
    value,

    fallback = 0,
) {
    if (
        typeof value === 'number'

        && Number.isSafeInteger(value)
    ) {
        return value;
    }

    return fallback;
}


/* =========================================================
   19. DATE SERIALIZATION
========================================================= */

function normalizePublicDate(value) {
    if (
        value === null

        || value === undefined

        || value === ''
    ) {
        return null;
    }

    if (
        typeof value !== 'string'

        && !(value instanceof Date)
    ) {
        return null;
    }

    const date =
        value instanceof Date

            ? value

            : new Date(value);

    if (
        !Number.isFinite(
            date.getTime(),
        )
    ) {
        return null;
    }

    return date.toISOString();
}


/* =========================================================
   20. SAFE RESPONSE SERIALIZATION
========================================================= */

export function serializeContactResponse(value) {
    const serializeSupportResponse =
        requireSupportServiceMethod(
            CONTACT_INTEGRATION_CONTRACT
                .support
                .SERIALIZE_RESPONSE,
        );

    return serializeSupportResponse(value);
}


/* =========================================================
   21. SAFE SUPPORT ACTION SERIALIZATION
========================================================= */

function serializeContactAction(value) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (!isPublicContactContent(value)) {
        return null;
    }

    const serializeSupportAction =
        requireSupportServiceMethod(
            CONTACT_INTEGRATION_CONTRACT
                .support
                .SERIALIZE_ACTION,
        );

    return serializeSupportAction(value);
}


/* =========================================================
   22. PUBLISHED CONTENT DOCUMENT GUARD
========================================================= */

function assertPublishedPageDocument(
    document,

    expectedPageKey,
) {
    if (
        !isPublicContactContent(
            document,

            {
                requirePublication: true,
            },
        )

        || document.pageKey !== expectedPageKey

        || !isPublicContactContent(
            document.content,
        )
    ) {
        throw createConfigurationError();
    }

    return document;
}


/* =========================================================
   23. GET PUBLISHED CONTACT PAGE
========================================================= */

export async function getPublishedContactPage(
    options = {},
) {
    assertContactServiceEnabled();

    assertContentAvailable();

    const serviceOptions =
        normalizeContactServiceOptions(
            options,
        );

    const document =
        await getPageDocument(
            'contact',

            serviceOptions,
        );

    return assertPublishedPageDocument(
        document,

        'contact',
    );
}


/* =========================================================
   24. GET PUBLISHED SUPPORT PAGE
========================================================= */

export async function getPublishedSupportPage(
    options = {},
) {
    assertSupportEnabled();

    assertContentAvailable();

    const serviceOptions =
        normalizeContactServiceOptions(
            options,
        );

    const document =
        await getPageDocument(
            'support',

            serviceOptions,
        );

    return assertPublishedPageDocument(
        document,

        'support',
    );
}


/* =========================================================
   25. PUBLISHED SECTION EXTRACTION

   Direct content keys follow the frontend
   mock Content contract.

   The normalized sections collection
   provides the alternate Content contract.
========================================================= */

function extractPublishedSection(
    document,

    sectionKey,
) {
    if (
        hasOwn(
            document.content,

            sectionKey,
        )
    ) {
        const section =
            document.content[sectionKey];

        return isPublicContactContent(section)

            ? section

            : null;
    }

    if (!Array.isArray(document.sections)) {
        return null;
    }

    const section =
        document.sections.find(
            (item) =>
                item?.key === sectionKey,
        );

    if (
        !isPublicContactContent(section)

        || !isPublicContactContent(
            section.content,
        )
    ) {
        return null;
    }

    return section.content;
}


/* =========================================================
   26. CONTACT CATEGORY DTO
========================================================= */

export function serializeContactCategory(
    value,

    index = 0,
) {
    if (!isPublicContactContent(value)) {
        return null;
    }

    const id =
        normalizeContactIdentifier(
            value.id

            ?? value.value

            ?? value.code,
        );

    const categoryValue =
        normalizeContactIdentifier(
            value.value

            ?? value.code

            ?? id,
        );

    const label =
        normalizePublicText(
            value.label

            ?? value.name

            ?? value.title,

            CONTACT_SERVICE_LIMITS
                .MAX_CATEGORY_LENGTH,
        );

    if (
        !id

        || !categoryValue

        || !label
    ) {
        return null;
    }

    return {
        id,

        value:
            categoryValue,

        label,

        description:
            normalizePublicText(
                value.description,

                CONTACT_SERVICE_LIMITS
                    .MAX_CATEGORY_DESCRIPTION_LENGTH,
            ),

        enabled:
            true,

        visible:
            true,

        sortOrder:
            normalizeSortOrder(
                value.sortOrder,

                (index + 1) * 10,
            ),
    };
}


/* =========================================================
   27. CONTACT CATEGORY COLLECTION
========================================================= */

export function serializeContactCategories(value) {
    if (!Array.isArray(value)) {
        return [];
    }

    if (
        value.length >
        CONTACT_SERVICE_LIMITS.MAX_CATEGORIES
    ) {
        throw createInvalidConfigurationError();
    }

    const categories = [];

    const identifiers =
        new Set();

    const categoryValues =
        new Set();

    for (
        const [index, source]
        of value.entries()
    ) {
        const category =
            serializeContactCategory(
                source,

                index,
            );

        if (!category) {
            continue;
        }

        if (
            identifiers.has(category.id)

            || categoryValues.has(category.value)
        ) {
            throw createInvalidConfigurationError();
        }

        identifiers.add(category.id);

        categoryValues.add(category.value);

        categories.push(category);
    }

    return categories.sort(
        (first, second) =>
            first.sortOrder - second.sortOrder

            || first.id.localeCompare(
                second.id,
            ),
    );
}


/* =========================================================
   28. CONTACT FIELD CONFIGURATION
========================================================= */

function serializeContactField(
    value,

    defaults,
) {
    const source =
        isPlainObject(value)

            ? value

            : {};

    const enabled =
        defaults.required

            ? true

            : source.enabled !== false;

    const required =
        enabled

        && (
            defaults.required

            || source.required === true
        );

    const configuredMaximum =
        source.maxLength;

    const maxLength =
        Number.isSafeInteger(configuredMaximum)

            && configuredMaximum >= 1

            ? Math.min(
                configuredMaximum,

                defaults.maxLength,
            )

            : defaults.maxLength;

    return {
        enabled,

        required,

        maxLength,

        label:
            normalizePublicText(
                source.label,

                CONTACT_SERVICE_LIMITS
                    .MAX_LABEL_LENGTH,

                defaults.label,
            ),

        placeholder:
            normalizePublicText(
                source.placeholder,

                CONTACT_SERVICE_LIMITS
                    .MAX_PLACEHOLDER_LENGTH,

                defaults.placeholder,
            ),
    };
}


/* =========================================================
   29. CONTACT FIELDS DTO
========================================================= */

export function serializeContactFields(value = {}) {
    const source =
        isPlainObject(value)

            ? value

            : {};

    return Object.fromEntries(
        Object.entries(
            CONTACT_FIELD_DEFAULTS,
        ).map(
            ([field, defaults]) => [
                field,

                serializeContactField(
                    source[field],

                    defaults,
                ),
            ],
        ),
    );
}


/* =========================================================
   30. PRIVACY POLICY VERSION NORMALIZATION
========================================================= */

export function normalizePrivacyPolicyVersion(value) {
    if (typeof value !== 'string') {
        return null;
    }

    const version =
        value.trim();

    if (
        !version

        || version.length >
        CONTACT_SERVICE_LIMITS
            .MAX_PRIVACY_VERSION_LENGTH

        || SINGLE_LINE_CONTROL_PATTERN.test(
            version,
        )
    ) {
        return null;
    }

    return version;
}


/* =========================================================
   31. PUBLISHED PRIVACY POLICY RETRIEVAL

   Consent must reference the actual
   published legal document.

   No hardcoded policy version or
   frontend-provided publication metadata.
========================================================= */

export async function getCurrentPrivacyPolicy(
    options = {},
) {
    assertContactServiceEnabled();

    if (contentConfig.enabled !== true) {
        throw createPrivacyPolicyUnavailableError();
    }

    const serviceOptions =
        normalizeContactServiceOptions(
            options,
        );

    let document;

    try {
        document =
            await getLegalPageDocument(
                PRIVACY_POLICY_PAGE_KEY,

                serviceOptions,
            );
    } catch (error) {
        if (
            error instanceof ApiError

            && (
                error.statusCode === 404

                || error.statusCode === 503
            )
        ) {
            throw createPrivacyPolicyUnavailableError();
        }

        throw error;
    }

    if (
        !isPublicContactContent(
            document,

            {
                requirePublication: true,
            },
        )

        || document.pageKey
        !== PRIVACY_POLICY_PAGE_KEY
    ) {
        throw createPrivacyPolicyUnavailableError();
    }

    const version =
        normalizePrivacyPolicyVersion(
            document.version,
        );

    if (!version) {
        throw createPrivacyPolicyUnavailableError();
    }

    const publishedAt =
        normalizePublicDate(
            document.publishedAt,
        );

    if (
        !publishedAt

        || Date.parse(publishedAt) > Date.now()
    ) {
        throw createPrivacyPolicyUnavailableError();
    }

    return {
        pageKey:
            PRIVACY_POLICY_PAGE_KEY,

        path:
            PRIVACY_POLICY_PATH,

        version,

        effectiveDate:
            typeof document.effectiveDate === 'string'

                ? document.effectiveDate

                : null,

        publishedAt,
    };
}


/* =========================================================
   32. PRIVACY POLICY AVAILABILITY

   Configuration retrieval can succeed
   while submission remains unavailable.
========================================================= */

async function getPrivacyPolicyAvailability(
    options = {},
) {
    try {
        return await getCurrentPrivacyPolicy(
            options,
        );
    } catch (error) {
        if (
            error instanceof ContactServiceError

            && error.code ===
            CONTACT_SERVICE_ERROR_CODES
                .PRIVACY_POLICY_UNAVAILABLE
        ) {
            return null;
        }

        throw error;
    }
}


/* =========================================================
   33. PRIVACY CONSENT ENFORCEMENT
========================================================= */

export function assertPrivacyConsent(value) {
    if (value !== true) {
        throw new ContactServiceError(
            422,

            'You must acknowledge the privacy policy before submitting an enquiry.',

            CONTACT_SERVICE_ERROR_CODES
                .PRIVACY_CONSENT_REQUIRED,

            {
                field: 'acceptedPrivacy',
            },
        );
    }

    return true;
}


/* =========================================================
   34. PRIVACY POLICY VERSION VERIFICATION
========================================================= */

export function assertPrivacyPolicyVersion(
    acknowledgedVersion,

    currentPolicy,
) {
    const version =
        normalizePrivacyPolicyVersion(
            acknowledgedVersion,
        );

    if (!version) {
        throw new ContactServiceError(
            422,

            'The acknowledged privacy policy version is required.',

            CONTACT_SERVICE_ERROR_CODES
                .PRIVACY_VERSION_REQUIRED,

            {
                field: 'privacyPolicyVersion',
            },
        );
    }

    if (
        !isPlainObject(currentPolicy)

        || !normalizePrivacyPolicyVersion(
            currentPolicy.version,
        )
    ) {
        throw createPrivacyPolicyUnavailableError();
    }

    if (version !== currentPolicy.version) {
        throw new ContactServiceError(
            409,

            'The privacy policy has changed. Please review and acknowledge the current version.',

            CONTACT_SERVICE_ERROR_CODES
                .PRIVACY_VERSION_MISMATCH,

            {
                currentVersion:
                    currentPolicy.version,

                privacyPath:
                    PRIVACY_POLICY_PATH,
            },
        );
    }

    return version;
}


/* =========================================================
   35. CONTACT SUBMISSION AVAILABILITY
========================================================= */

function resolveSubmissionAvailability(
    source,

    categories,

    privacyPolicy,
) {
    return (
        supportConfig.enabled === true

        && supportConfig.contactEnabled === true

        && supportConfig.contactSubmissionEnabled
        === true

        && contentConfig.enabled === true

        && source.submissionEnabled !== false

        && source.settings?.submissionEnabled
        !== false

        && categories.length > 0

        && privacyPolicy !== null
    );
}


/* =========================================================
   36. CONTACT CONFIGURATION DTO
========================================================= */

export function serializeContactConfiguration(
    source,

    privacyPolicy = null,
) {
    if (!isPublicContactContent(source)) {
        throw createConfigurationError();
    }

    const categories =
        serializeContactCategories(
            source.categories,
        );

    const fields =
        serializeContactFields(
            source.fields,
        );

    const submissionEnabled =
        resolveSubmissionAvailability(
            source,

            categories,

            privacyPolicy,
        );

    return {
        ...getContactPublicationFlags(),

        title:
            normalizePublicText(
                source.title,

                CONTACT_SERVICE_LIMITS
                    .MAX_TITLE_LENGTH,

                'Contact Us',
            ),

        description:
            normalizePublicText(
                source.description,

                CONTACT_SERVICE_LIMITS
                    .MAX_DESCRIPTION_LENGTH,
            ),

        submitLabel:
            normalizePublicText(
                source.submitLabel,

                CONTACT_SERVICE_LIMITS
                    .MAX_LABEL_LENGTH,

                'Send Message',
            ),

        submittingLabel:
            normalizePublicText(
                source.submittingLabel,

                CONTACT_SERVICE_LIMITS
                    .MAX_LABEL_LENGTH,

                'Sending Message...',
            ),

        requirePrivacyConsent:
            true,

        privacyPath:
            PRIVACY_POLICY_PATH,

        privacyPolicyVersion:
            privacyPolicy?.version ?? null,

        privacyPolicyAvailable:
            privacyPolicy !== null,

        privacyPolicy:
            privacyPolicy,

        categories,

        fields,

        settings: {
            showCharacterCount:
                source.settings?.showCharacterCount
                !== false,

            submissionEnabled,

            attachmentsEnabled:
                false,

            previewOnly:
                false,
        },

        submissionEnabled,
    };
}


/* =========================================================
   37. LOAD PUBLISHED CONTACT FORM
========================================================= */

async function loadPublishedContactForm(
    options = {},
) {
    const document =
        await getPublishedContactPage(
            options,
        );

    const form =
        extractPublishedSection(
            document,

            'form',
        );

    if (!form) {
        throw createConfigurationError();
    }

    return form;
}


/* =========================================================
   38. GET CONTACT CONFIGURATION
========================================================= */

export async function getContactConfiguration(
    options = {},
) {
    assertContactServiceEnabled();

    const serviceOptions =
        normalizeContactServiceOptions(
            options,
        );

    const [
        form,

        privacyPolicy,
    ] = await Promise.all([
        loadPublishedContactForm(
            serviceOptions,
        ),

        getPrivacyPolicyAvailability(
            serviceOptions,
        ),
    ]);

    const configuration =
        serializeContactConfiguration(
            form,

            privacyPolicy,
        );

    return serializeContactResponse({
        configuration,

        ...getContactPublicationFlags(),
    });
}


/* =========================================================
   39. GET CONTACT CATEGORIES

   Category listing does not depend on
   the privacy policy being available.
========================================================= */

export async function getContactCategories(
    options = {},
) {
    assertContactServiceEnabled();

    const form =
        await loadPublishedContactForm(
            options,
        );

    const categories =
        serializeContactCategories(
            form.categories,
        );

    return serializeContactResponse({
        categories,

        ...getContactPublicationFlags(),
    });
}


/* =========================================================
   40. REQUIRE AVAILABLE ENQUIRY CATEGORY
========================================================= */

export function requireContactCategory(
    value,

    categories,
) {
    const identifier =
        normalizeContactIdentifier(
            value,
        );

    if (!identifier) {
        throw new ContactServiceError(
            422,

            'Please select a valid enquiry category.',

            CONTACT_SERVICE_ERROR_CODES
                .CATEGORY_INVALID,

            {
                field: 'category',
            },
        );
    }

    if (!Array.isArray(categories)) {
        throw createInvalidConfigurationError();
    }

    /*
     * The frontend submits category.value.
     * Do not match arbitrary display labels.
     */

    const category =
        categories.find(
            (item) =>
                item.value === identifier

                && item.enabled === true

                && item.visible === true,
        );

    if (!category) {
        throw new ContactServiceError(
            422,

            'The selected enquiry category is unavailable.',

            CONTACT_SERVICE_ERROR_CODES
                .CATEGORY_UNAVAILABLE,

            {
                field: 'category',
            },
        );
    }

    return category;
}


/* =========================================================
   41. SUPPORT CHANNEL DTO
========================================================= */

export function serializeSupportChannel(
    source,

    index = 0,
) {
    if (!isPublicContactContent(source)) {
        return null;
    }

    const id =
        normalizeContactIdentifier(
            source.id

            ?? source.code,
        );

    const title =
        normalizePublicText(
            source.title

            ?? source.name,

            150,
        );

    if (
        !id

        || !title
    ) {
        return null;
    }

    const type =
        normalizePublicText(
            source.type,

            CONTACT_SERVICE_LIMITS
                .MAX_CHANNEL_TYPE_LENGTH,

            'resource',
        );

    const normalizedType =
        type.toLowerCase();

    /*
     * Do not advertise operational channels
     * that are disabled in the environment.
     */

    if (
        [
            'live-chat',

            'livechat',

            'chat',
        ].includes(normalizedType)

        && supportConfig.liveChatEnabled !== true
    ) {
        return null;
    }

    if (
        [
            'ticket',

            'tickets',

            'support-ticket',
        ].includes(normalizedType)

        && supportConfig.ticketsEnabled !== true
    ) {
        return null;
    }

    if (
        [
            'contact',

            'contact-form',

            'enquiry',
        ].includes(normalizedType)

        && supportConfig.contactEnabled !== true
    ) {
        return null;
    }

    return {
        id,

        type,

        title,

        description:
            normalizePublicText(
                source.description,

                CONTACT_SERVICE_LIMITS
                    .MAX_CHANNEL_DESCRIPTION_LENGTH,
            ),

        icon:
            normalizePublicText(
                source.icon,

                CONTACT_SERVICE_LIMITS
                    .MAX_ICON_LENGTH,

                'help',
            ),

        action:
            serializeContactAction(
                source.action,
            ),

        enabled:
            true,

        visible:
            true,

        sortOrder:
            normalizeSortOrder(
                source.sortOrder,

                (index + 1) * 10,
            ),
    };
}


/* =========================================================
   42. SUPPORT CHANNEL COLLECTION
========================================================= */

export function serializeSupportChannels(value) {
    if (!Array.isArray(value)) {
        return [];
    }

    if (
        value.length >
        CONTACT_SERVICE_LIMITS.MAX_CHANNELS
    ) {
        throw createInvalidConfigurationError();
    }

    const channels = [];

    const identifiers =
        new Set();

    for (
        const [index, source]
        of value.entries()
    ) {
        const channel =
            serializeSupportChannel(
                source,

                index,
            );

        if (!channel) {
            continue;
        }

        if (identifiers.has(channel.id)) {
            throw createInvalidConfigurationError();
        }

        identifiers.add(channel.id);

        channels.push(channel);
    }

    return channels.sort(
        (first, second) =>
            first.sortOrder - second.sortOrder

            || first.id.localeCompare(
                second.id,
            ),
    );
}


/* =========================================================
   43. GET PUBLISHED SUPPORT CHANNELS

   Actual frontend source:

   support.content.contact.channels
========================================================= */

export async function getSupportChannels(
    options = {},
) {
    assertSupportEnabled();

    const document =
        await getPublishedSupportPage(
            options,
        );

    const contact =
        extractPublishedSection(
            document,

            'contact',
        );

    const channels =
        contact

            ? serializeSupportChannels(
                contact.channels,
            )

            : [];

    return serializeContactResponse({
        channels,

        ...getContactPublicationFlags(),
    });
}


/* =========================================================
   44. SERVER-SIDE VISITOR IDENTITY

   Never accept customerId or customer_id
   from the request body.
========================================================= */

export function resolveContactVisitor(req) {
    /*
     * Throws if optional authentication
     * middleware did not initialize context.
     */

    getVisitorContext(req);

    if (isCustomerVisitor(req)) {
        const customerId =
            normalizeCustomerIdentifier(
                getOptionalCustomerId(req),
            );

        if (!customerId) {
            throw new ContactServiceError(
                401,

                'The authenticated customer could not be identified.',

                CONTACT_SERVICE_ERROR_CODES
                    .VISITOR_INVALID,
            );
        }

        return Object.freeze({
            type: 'customer',

            customerId,
        });
    }

    if (isGuestVisitor(req)) {
        return Object.freeze({
            type: 'guest',

            customerId: null,
        });
    }

    /*
     * Do not downgrade an inconsistent
     * authenticated context to a guest.
     */

    throw new ContactServiceError(
        401,

        'The contact visitor could not be identified.',

        CONTACT_SERVICE_ERROR_CODES
            .VISITOR_INVALID,
    );
}


/* =========================================================
   45. HONEYPOT INSPECTION
========================================================= */

export function isContactHoneypotTriggered(value) {
    if (
        value === undefined

        || value === null
    ) {
        return false;
    }

    if (typeof value !== 'string') {
        throw createInvalidFieldError(
            'website',
        );
    }

    /*
     * Any non-empty value triggers
     * the honeypot, including whitespace.
     */

    return value.length > 0;
}


/* =========================================================
   46. REQUIRED SUBMISSION TEXT

   Never silently truncate submitted
   personal information or messages.
========================================================= */

function normalizeSubmissionText(
    value,

    {
        field,

        maximumLength,

        required = true,

        multiline = false,
    },
) {
    if (
        value === undefined

        || value === null
    ) {
        if (!required) {
            return '';
        }

        throw createInvalidFieldError(field);
    }

    if (typeof value !== 'string') {
        throw createInvalidFieldError(field);
    }

    const prohibitedCharacters =
        multiline

            ? MULTILINE_CONTROL_PATTERN

            : SINGLE_LINE_CONTROL_PATTERN;

    if (
        prohibitedCharacters.test(value)
    ) {
        throw createInvalidFieldError(field);
    }

    const normalized =
        value.trim();

    if (
        normalized.length > maximumLength

        || (
            required

            && !normalized
        )
    ) {
        throw createInvalidFieldError(field);
    }

    return normalized;
}


/* =========================================================
   47. EMAIL NORMALIZATION
========================================================= */

export function normalizeContactEmail(
    value,

    maximumLength =
    CONTACT_SERVICE_LIMITS.MAX_EMAIL_LENGTH,
) {
    const email =
        normalizeSubmissionText(
            value,

            {
                field: 'email',

                maximumLength,
            },
        );

    if (!EMAIL_PATTERN.test(email)) {
        throw createInvalidFieldError(
            'email',
        );
    }

    const separator =
        email.lastIndexOf('@');

    const localPart =
        email.slice(
            0,

            separator,
        );

    const domain =
        email.slice(
            separator + 1,
        ).toLowerCase();

    if (
        !localPart

        || localPart.length > 64

        || !domain

        || domain.startsWith('.')

        || domain.endsWith('.')

        || domain.includes('..')
    ) {
        throw createInvalidFieldError(
            'email',
        );
    }

    /*
     * Preserve the local part.
     * Normalize only the domain.
     */

    return `${localPart}@${domain}`;
}


/* =========================================================
   48. PHONE NORMALIZATION
========================================================= */

export function normalizeContactPhone(
    value,

    {
        required = false,

        maximumLength =
        CONTACT_SERVICE_LIMITS.MAX_PHONE_LENGTH,
    } = {},
) {
    const phone =
        normalizeSubmissionText(
            value,

            {
                field: 'phone',

                maximumLength,

                required,
            },
        );

    if (!phone) {
        return null;
    }

    if (!PHONE_PATTERN.test(phone)) {
        throw createInvalidFieldError(
            'phone',
        );
    }

    const digits =
        phone.replace(/\D/gu, '');

    if (
        digits.length < 7

        || digits.length > 15
    ) {
        throw createInvalidFieldError(
            'phone',
        );
    }

    /*
     * Preserve the supplied telephone
     * formatting. Do not infer a country.
     */

    return phone;
}


/* =========================================================
   49. CONTACT NAME NORMALIZATION
========================================================= */

export function normalizeContactName(
    firstName,

    lastName,
) {
    const normalizedFirstName =
        normalizeSubmissionText(
            firstName,

            {
                field: 'firstName',

                maximumLength:
                    CONTACT_SERVICE_LIMITS
                        .MAX_FIRST_NAME_LENGTH,
            },
        );

    const normalizedLastName =
        normalizeSubmissionText(
            lastName,

            {
                field: 'lastName',

                maximumLength:
                    CONTACT_SERVICE_LIMITS
                        .MAX_LAST_NAME_LENGTH,
            },
        );

    const name =
        `${normalizedFirstName} ${normalizedLastName}`
            .replace(/\s+/gu, ' ')
            .trim();

    if (
        !name

        || name.length >
        CONTACT_SERVICE_LIMITS.MAX_NAME_LENGTH
    ) {
        throw createInvalidFieldError(
            'name',
        );
    }

    return name;
}


/* =========================================================
   50. TRUSTED SUBMISSION SHAPE

   This is defence in depth.

   Endpoint-specific Zod validation
   remains the primary validation layer.
========================================================= */

function assertContactSubmissionShape(value) {
    if (!isPlainObject(value)) {
        throw new ContactServiceError(
            422,

            'The contact submission is invalid.',

            CONTACT_SERVICE_ERROR_CODES
                .SUBMISSION_INVALID,
        );
    }

    const allowedFields =
        new Set([
            'firstName',

            'lastName',

            'email',

            'phone',

            'category',

            'subject',

            'message',

            'acceptedPrivacy',

            'privacyPolicyVersion',

            'website',
        ]);

    for (const key of Reflect.ownKeys(value)) {
        if (
            typeof key !== 'string'

            || !allowedFields.has(key)
        ) {
            throw new ContactServiceError(
                422,

                'Unsupported contact submission fields were supplied.',

                CONTACT_SERVICE_ERROR_CODES
                    .SUBMISSION_INVALID,
            );
        }

        const descriptor =
            Object.getOwnPropertyDescriptor(
                value,

                key,
            );

        if (
            !descriptor

            || !hasOwn(descriptor, 'value')
        ) {
            throw new ContactServiceError(
                422,

                'The contact submission is invalid.',

                CONTACT_SERVICE_ERROR_CODES
                    .SUBMISSION_INVALID,
            );
        }
    }

    return true;
}


/* =========================================================
   51. PUBLISHED FIELD REQUIREMENTS
========================================================= */

function assertContactFieldRequirements(
    configuration,
) {
    if (
        !isPlainObject(configuration)

        || !isPlainObject(configuration.fields)
    ) {
        throw createInvalidConfigurationError();
    }

    for (
        const field
        of REQUIRED_CONTACT_FIELDS
    ) {
        const definition =
            configuration.fields[field];

        if (
            !isPlainObject(definition)

            || definition.enabled !== true

            || definition.required !== true

            || !Number.isSafeInteger(
                definition.maxLength,
            )

            || definition.maxLength < 1
        ) {
            throw createInvalidConfigurationError();
        }
    }

    return true;
}


/* =========================================================
   52. NORMALIZE CONTACT SUBMISSION
========================================================= */

export function normalizeContactSubmission(
    input,

    configuration,

    privacyPolicy,
) {
    assertContactSubmissionShape(input);

    assertContactFieldRequirements(
        configuration,
    );

    assertPrivacyConsent(
        input.acceptedPrivacy,
    );

    const privacyPolicyVersion =
        assertPrivacyPolicyVersion(
            input.privacyPolicyVersion,

            privacyPolicy,
        );

    const category =
        requireContactCategory(
            input.category,

            configuration.categories,
        );

    const fields =
        configuration.fields;

    const firstName =
        normalizeSubmissionText(
            input.firstName,

            {
                field: 'firstName',

                maximumLength:
                    fields.firstName.maxLength,
            },
        );

    const lastName =
        normalizeSubmissionText(
            input.lastName,

            {
                field: 'lastName',

                maximumLength:
                    fields.lastName.maxLength,
            },
        );

    const email =
        normalizeContactEmail(
            input.email,

            fields.email.maxLength,
        );

    let phone = null;

    if (fields.phone.enabled === true) {
        phone =
            normalizeContactPhone(
                input.phone,

                {
                    required:
                        fields.phone.required === true,

                    maximumLength:
                        fields.phone.maxLength,
                },
            );
    } else if (
        input.phone !== undefined

        && input.phone !== null

        && input.phone !== ''
    ) {
        throw createInvalidFieldError(
            'phone',
        );
    }

    const subject =
        normalizeSubmissionText(
            input.subject,

            {
                field: 'subject',

                maximumLength:
                    fields.subject.maxLength,
            },
        );

    const message =
        normalizeSubmissionText(
            input.message,

            {
                field: 'message',

                maximumLength:
                    fields.message.maxLength,

                multiline:
                    true,
            },
        );

    return Object.freeze({
        name:
            normalizeContactName(
                firstName,

                lastName,
            ),

        email,

        phone,

        category:
            category.value,

        subject,

        message,

        privacyPolicyVersion,

        acceptedPrivacy:
            true,
    });
}


/* =========================================================
   53. CONTACT PERSISTENCE INPUT

   Explicit allowlist of repository fields.

   No status override, client timestamps,
   honeypot or arbitrary customer identity.
========================================================= */

function createContactPersistenceInput(
    submission,
    visitor,
) {
    if (
        !isPlainObject(submission)
        || submission.acceptedPrivacy !== true
    ) {
        throw new ContactServiceError(
            422,
            'Privacy consent is required.',
            CONTACT_SERVICE_ERROR_CODES
                .PRIVACY_CONSENT_REQUIRED,
        );
    }

    if (
        !isPlainObject(visitor)
        || ![
            'guest',
            'customer',
        ].includes(visitor.type)
    ) {
        throw new ContactServiceError(
            401,
            'The contact visitor is invalid.',
            CONTACT_SERVICE_ERROR_CODES
                .VISITOR_INVALID,
        );
    }

    const customerId =
        visitor.type === 'customer'
            ? normalizeCustomerIdentifier(
                visitor.customerId,
            )
            : null;

    if (
        (
            visitor.type === 'customer'
            && !customerId
        )
        || (
            visitor.type === 'guest'
            && visitor.customerId !== null
        )
    ) {
        throw new ContactServiceError(
            401,
            'The contact visitor is invalid.',
            CONTACT_SERVICE_ERROR_CODES
                .VISITOR_INVALID,
        );
    }

    /*
     * Preserve the normalized combined name.
     *
     * The repository accepts either a combined
     * name or separate firstName and lastName.
     */

    const input = Object.freeze({
        name:
            submission.name,

        email:
            submission.email,

        phone:
            submission.phone,

        category:
            submission.category,

        subject:
            submission.subject,

        message:
            submission.message,

        acceptedPrivacy:
            submission.acceptedPrivacy,

        privacyPolicyVersion:
            submission.privacyPolicyVersion,
    });

    /*
     * Authentication context is separate from
     * the normalized public form data.
     */

    const context = Object.freeze({
        customerId,
    });

    /*
     * Do not supply status, timestamps, honeypot
     * data or database identifiers in the input.
     *
     * The repository generates the privacy
     * acceptance timestamp using CURRENT_TIMESTAMP.
     */

    return Object.freeze({
        input,
        context,
    });
}


/* =========================================================
   54. PERSISTENCE RESULT VALIDATION

   Accept only an explicitly successful
   single-row insertion.

   The final reconciliation must align
   this with the actual repository result.
========================================================= */

function assertContactPersistenceResult(result) {
    if (!isPlainObject(result)) {
        throw new ContactServiceError(
            500,
            'The contact message could not be saved.',
            CONTACT_SERVICE_ERROR_CODES
                .PERSISTENCE_FAILED,
        );
    }

    const identifier =
        normalizeCustomerIdentifier(
            result.id,
        );

    const createdAt =
        result.createdAt;

    const validCreatedAt =
        typeof createdAt === 'string'
        && createdAt.trim().length > 0
        && Number.isFinite(
            Date.parse(createdAt),
        );

    if (
        !identifier
        || result.status !== 'new'
        || result.accepted !== true
        || !validCreatedAt
    ) {
        throw new ContactServiceError(
            500,
            'The contact message could not be saved.',
            CONTACT_SERVICE_ERROR_CODES
                .PERSISTENCE_FAILED,
        );
    }

    return true;
}


/* =========================================================
   55. SAFE CONTACT SUBMISSION RESPONSE

   Do not expose:

   - Database primary keys
   - Customer identifiers
   - Email addresses
   - Telephone numbers
   - Message contents
   - Honeypot detection
   - Internal persistence metadata
========================================================= */

export function createContactSubmissionResponse() {
    return serializeContactResponse({
        accepted:
            true,

        message:
            'Your enquiry has been received.',

        isMock:
            false,

        isPreview:
            false,
    });
}


/* =========================================================
   56. PERSIST CONTACT MESSAGE

   This function remains private.

   All public submissions must pass the
   trusted request adapter.
========================================================= */

async function persistContactMessage(
    submission,
    visitor,
) {
    assertContactSubmissionEnabled();

    const createContactMessage =
        requireRepositoryMethod(
            CONTACT_INTEGRATION_CONTRACT
                .repository
                .CREATE_MESSAGE,
        );

    const {
        input,
        context,
    } = createContactPersistenceInput(
        submission,
        visitor,
    );

    /*
     * Supply normalized contact information
     * and trusted authentication context
     * as separate repository arguments.
     */

    const result =
        await createContactMessage(
            input,
            context,
        );

    assertContactPersistenceResult(
        result,
    );

    /*
     * Do not expose internal identifiers,
     * customer details or persistence metadata.
     */

    return createContactSubmissionResponse();
}


/* =========================================================
   57. CONTACT SUBMISSION ORCHESTRATION

   Private operation: callers cannot
   supply arbitrary visitor identities.
========================================================= */

async function processContactSubmission(
    input,

    req,
) {
    assertContactSubmissionEnabled();

    assertContactSubmissionShape(
        input,
    );

    const visitor =
        resolveContactVisitor(req);

    /*
     * Honeypot submissions are discarded
     * without exposing the detection rule
     * in the public response.
     */

    if (
        isContactHoneypotTriggered(
            input.website,
        )
    ) {
        return createContactSubmissionResponse();
    }

    assertPrivacyConsent(
        input.acceptedPrivacy,
    );

    /*
     * Always refresh the published
     * configuration and legal document
     * before accepting a submission.
     */

    const options = {
        refresh: true,
    };

    const [
        form,

        privacyPolicy,
    ] = await Promise.all([
        loadPublishedContactForm(
            options,
        ),

        getCurrentPrivacyPolicy(
            options,
        ),
    ]);

    const configuration =
        serializeContactConfiguration(
            form,

            privacyPolicy,
        );

    if (
        configuration.submissionEnabled
        !== true
    ) {
        throw new ContactServiceError(
            503,

            'Online enquiry submission is unavailable.',

            CONTACT_SERVICE_ERROR_CODES
                .SUBMISSION_DISABLED,
        );
    }

    const submission =
        normalizeContactSubmission(
            input,

            configuration,

            privacyPolicy,
        );

    return persistContactMessage(
        submission,

        visitor,
    );
}


/* =========================================================
   58. TRUSTED REQUEST ADAPTER RESOLUTION
========================================================= */

function requireContactRequestAdapter(
    operation,
) {
    const methodName =
        CONTACT_INTEGRATION_CONTRACT
            .validation[operation];

    if (!methodName) {
        throw createIntegrationError(
            'contact request adapter',
        );
    }

    return requireValidationMethod(
        methodName,
    );
}


/* =========================================================
   59. CONTACT CONFIGURATION REQUEST ADAPTER
========================================================= */

export async function getContactConfigurationFromRequest(
    req,
) {
    const toRepositoryInput =
        requireContactRequestAdapter(
            'CONFIGURATION',
        );

    /*
     * The validation adapter must verify
     * the trusted endpoint-specific envelope.
     */

    toRepositoryInput(req);

    return getContactConfiguration();
}


/* =========================================================
   60. CONTACT CATEGORIES REQUEST ADAPTER
========================================================= */

export async function getContactCategoriesFromRequest(
    req,
) {
    const toRepositoryInput =
        requireContactRequestAdapter(
            'CATEGORIES',
        );

    toRepositoryInput(req);

    return getContactCategories();
}


/* =========================================================
   61. SUPPORT CHANNELS REQUEST ADAPTER
========================================================= */

export async function getSupportChannelsFromRequest(
    req,
) {
    const toRepositoryInput =
        requireContactRequestAdapter(
            'CHANNELS',
        );

    toRepositoryInput(req);

    return getSupportChannels();
}


/* =========================================================
   62. CONTACT SUBMISSION REQUEST ADAPTER

   The only exported submission entry point.

   Route middleware must establish:

   - Rate limiting
   - Strict optional authentication
   - CSRF protection
   - Trusted endpoint validation
========================================================= */

export async function submitContactMessageFromRequest(
    req,
) {
    assertContactSubmissionEnabled();

    const toSubmissionInput =
        requireContactRequestAdapter(
            'SUBMIT',
        );

    /*
     * Read only the trusted, validated form fields.
     *
     * Authentication context is resolved separately
     * by processContactSubmission().
     *
     * Honeypot inspection occurs before repository
     * validation and database persistence.
     */

    const input =
        toSubmissionInput(req);

    return processContactSubmission(
        input,
        req,
    );
}


/* =========================================================
   63. SUBMISSION ALIAS
========================================================= */

export const createContactMessageFromRequest =
    submitContactMessageFromRequest;


/* =========================================================
   64. CONTACT REQUEST ADAPTER REGISTRY
========================================================= */

export const CONTACT_SERVICE_REQUEST_ADAPTERS =
    Object.freeze({
        [CONTACT_SERVICE_OPERATIONS.CONFIGURATION]:
            getContactConfigurationFromRequest,

        [CONTACT_SERVICE_OPERATIONS.CATEGORIES]:
            getContactCategoriesFromRequest,

        [CONTACT_SERVICE_OPERATIONS.CHANNELS]:
            getSupportChannelsFromRequest,

        [CONTACT_SERVICE_OPERATIONS.SUBMIT]:
            submitContactMessageFromRequest,
    });


export function getContactServiceRequestAdapter(
    operation,
) {
    if (
        typeof operation !== 'string'

        || !hasOwn(
            CONTACT_SERVICE_REQUEST_ADAPTERS,

            operation,
        )
    ) {
        throw createIntegrationError(
            'contact request adapter',
        );
    }

    return CONTACT_SERVICE_REQUEST_ADAPTERS[
        operation
    ];
}


/* =========================================================
   65. INTEGRATION INSPECTION
========================================================= */

function inspectIntegration(
    integration,

    methodNames,
) {
    const available = [];

    const missing = [];

    for (const method of methodNames) {
        if (
            typeof integration[method]
            === 'function'
        ) {
            available.push(method);
        } else {
            missing.push(method);
        }
    }

    return {
        compatible:
            missing.length === 0,

        available,

        missing,
    };
}


/* =========================================================
   66. CONTACT INTEGRATION STATUS

   Static export inspection only.

   Does not execute database queries.
========================================================= */

export function getContactIntegrationStatus() {
    const repository =
        inspectIntegration(
            supportRepository,

            Object.values(
                CONTACT_INTEGRATION_CONTRACT
                    .repository,
            ),
        );

    const validation =
        inspectIntegration(
            supportValidation,

            [
                'requireValidatedSupportRequest',

                ...Object.values(
                    CONTACT_INTEGRATION_CONTRACT
                        .validation,
                ),
            ],
        );

    const support =
        inspectIntegration(
            supportService,

            Object.values(
                CONTACT_INTEGRATION_CONTRACT
                    .support,
            ),
        );

    return {
        compatible:
            repository.compatible

            && validation.compatible

            && support.compatible,

        repository,

        validation,

        support,

        content: {
            getPageDocument:
                typeof getPageDocument
                === 'function',

            getLegalPageDocument:
                typeof getLegalPageDocument
                === 'function',
        },

        authentication: {
            getVisitorContext:
                typeof getVisitorContext
                === 'function',

            getOptionalCustomerId:
                typeof getOptionalCustomerId
                === 'function',

            isGuestVisitor:
                typeof isGuestVisitor
                === 'function',

            isCustomerVisitor:
                typeof isCustomerVisitor
                === 'function',
        },

        runtimeVerified:
            false,
    };
}


/* =========================================================
   67. CONTACT COMPATIBILITY ASSERTION

   Intended for subsequent route integration.

   Not executed automatically.
========================================================= */

export function assertContactServiceCompatibility() {
    const status =
        getContactIntegrationStatus();

    if (!status.compatible) {
        throw createIntegrationError(
            'contact service',
        );
    }

    return true;
}


/* =========================================================
   68. CONTACT SERVICE CONFIGURATION

   Internal diagnostics only.
========================================================= */

export function getContactServiceConfiguration() {
    return {
        enabled:
            supportConfig.enabled === true

            && supportConfig.contactEnabled === true,

        submissionFeatureEnabled:
            supportConfig.enabled === true

            && supportConfig.contactEnabled === true

            && supportConfig.contactSubmissionEnabled
            === true,

        database: {
            table:
                'contact_messages',

            customerForeignKey:
                'customer_id',

            guestCustomerId:
                null,

            initialStatus:
                'new',

            categoryColumn:
                'category',

            privacyVersionColumn:
                'privacy_policy_version',

            privacyAcceptedAtColumn:
                'privacy_accepted_at',
        },

        content: {
            enabled:
                contentConfig.enabled === true,

            contactPageKey:
                'contact',

            supportPageKey:
                'support',

            publishedOnly:
                true,

            mockFallback:
                false,
        },

        privacy: {
            required:
                true,

            policyPageKey:
                PRIVACY_POLICY_PAGE_KEY,

            policyPath:
                PRIVACY_POLICY_PATH,

            versionVerification:
                true,

            serverGeneratedConsentTimestamp:
                true,
        },

        authentication: {
            guestSubmission:
                true,

            authenticatedSubmission:
                true,

            serverResolvedCustomerIdentity:
                true,

            strictOptionalAuthenticationRequired:
                true,
        },

        security: {
            trustedValidationRequired:
                true,

            csrfMiddlewareRequired:
                true,

            rateLimitMiddlewareRequired:
                true,

            honeypotEnabled:
                true,

            persistHoneypot:
                false,

            publicMessageRetrieval:
                false,

            publicCustomerIdentifiers:
                false,
        },

        features: {
            contactConfiguration:
                true,

            enquiryCategories:
                true,

            supportChannels:
                true,

            messagePersistence:
                true,

            attachments:
                false,

            liveChat:
                false,

            ticketCreation:
                false,

            emailDelivery:
                false,
        },

        limits:
            CONTACT_SERVICE_LIMITS,

        integration:
            getContactIntegrationStatus(),

        runtimeVerified:
            false,
    };
}


/* =========================================================
   69. DEFAULT CONTACT SERVICE EXPORT
========================================================= */

const contactService = Object.freeze({
    CONTACT_SERVICE_OPERATIONS,

    CONTACT_SERVICE_LIMITS,

    CONTACT_SERVICE_ERROR_CODES,

    CONTACT_FIELD_DEFAULTS,

    CONTACT_INTEGRATION_CONTRACT,

    CONTACT_SERVICE_REQUEST_ADAPTERS,

    ContactServiceError,

    assertSupportEnabled,

    assertContactServiceEnabled,

    assertContactSubmissionEnabled,

    getContactPublicationFlags,

    isPublicContactContent,

    normalizeContactServiceOptions,

    normalizeContactIdentifier,

    serializeContactResponse,

    getPublishedContactPage,

    getPublishedSupportPage,

    serializeContactCategory,

    serializeContactCategories,

    serializeContactFields,

    normalizePrivacyPolicyVersion,

    getCurrentPrivacyPolicy,

    assertPrivacyConsent,

    assertPrivacyPolicyVersion,

    serializeContactConfiguration,

    getContactConfiguration,

    getContactCategories,

    requireContactCategory,

    serializeSupportChannel,

    serializeSupportChannels,

    getSupportChannels,

    resolveContactVisitor,

    isContactHoneypotTriggered,

    normalizeContactEmail,

    normalizeContactPhone,

    normalizeContactName,

    normalizeContactSubmission,

    createContactSubmissionResponse,

    getContactConfigurationFromRequest,

    getContactCategoriesFromRequest,

    getSupportChannelsFromRequest,

    submitContactMessageFromRequest,

    createContactMessageFromRequest,

    getContactServiceRequestAdapter,

    getContactIntegrationStatus,

    assertContactServiceCompatibility,

    getContactServiceConfiguration,
});


export default contactService;
