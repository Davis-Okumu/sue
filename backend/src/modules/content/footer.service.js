import {
    contentConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    normalizeContentInternalUrl,
    normalizeContentExternalUrl,
    normalizeContentEmail,
    normalizeContentTelephone,
    normalizeContentContactUrl,
} from './content-url.utils.js';

/* =========================================================
   SUE — FOOTER SERVICE

   Responsibilities:
   - Published footer document enforcement
   - Footer configuration normalization
   - Link and link-group normalization
   - Social and legal link protection
   - Contact destination validation
   - Visibility filtering
   - Stable content ordering
   - Safe public response serialization

   This service does not query the database.

   The authoritative document is supplied by
   content.service.js.
========================================================= */

/* =========================================================
   1. SERVICE LIMITS
========================================================= */

export const FOOTER_SERVICE_LIMITS = Object.freeze({
    MAX_URL_LENGTH: 2048,
    MAX_JSON_DEPTH: 24,
    MAX_JSON_NODES: 10000,
    MAX_RESPONSE_BYTES: 512 * 1024,
});

/* =========================================================
   2. ERROR CODES
========================================================= */

export const FOOTER_SERVICE_ERROR_CODES = Object.freeze({
    CONTENT_DISABLED:
        'CONTENT_DISABLED',

    FOOTER_DISABLED:
        'FOOTER_CONTENT_DISABLED',

    INVALID_DOCUMENT:
        'INVALID_FOOTER_DOCUMENT',

    PUBLICATION_REQUIRED:
        'FOOTER_PUBLICATION_REQUIRED',

    INVALID_RESPONSE:
        'INVALID_FOOTER_RESPONSE',

    UNSAFE_CONTENT:
        'UNSAFE_FOOTER_CONTENT',

    RESPONSE_TOO_LARGE:
        'FOOTER_RESPONSE_TOO_LARGE',
});

/* =========================================================
   3. SERVICE ERROR CLASS
========================================================= */

export class FooterServiceError extends ApiError {
    constructor(
        message,
        code = FOOTER_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        statusCode = 500,
    ) {
        super(statusCode, message, {
            code,

            isOperational:
                statusCode < 500
                || statusCode === 503,

            expose:
                statusCode < 500
                || statusCode === 503,
        });

        this.name = 'FooterServiceError';
    }
}

/* =========================================================
   4. GENERAL HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype
        || prototype === null
    );
}

function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(
        object,
        key,
    );
}

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : '';
}

function normalizePropertyName(value) {
    return String(value)
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
}

/* =========================================================
   5. FEATURE GUARDS
========================================================= */

export function assertFooterServiceEnabled() {
    if (contentConfig.enabled !== true) {
        throw new FooterServiceError(
            'Dynamic website content is unavailable.',
            FOOTER_SERVICE_ERROR_CODES.CONTENT_DISABLED,
            503,
        );
    }

    if (contentConfig.footerEnabled !== true) {
        throw new FooterServiceError(
            'Dynamic footer content is unavailable.',
            FOOTER_SERVICE_ERROR_CODES.FOOTER_DISABLED,
            503,
        );
    }

    return true;
}

/* =========================================================
   6. VISIBILITY NORMALIZATION
========================================================= */

function isFalseFlag(value) {
    return (
        value === false
        || value === 0
        || value === '0'
        || value === 'false'
    );
}

function isTrueFlag(value) {
    return (
        value === true
        || value === 1
        || value === '1'
        || value === 'true'
    );
}

export function isFooterItemVisible(value) {
    if (!isPlainObject(value)) {
        return false;
    }

    const visibilityFlags = [
        'enabled',
        'visible',
        'published',
        'isPublished',
        'is_published',
        'isActive',
        'is_active',
    ];

    for (const key of visibilityFlags) {
        if (
            hasOwn(value, key)
            && isFalseFlag(value[key])
        ) {
            return false;
        }
    }

    if (
        isTrueFlag(value.isDraft)
        || isTrueFlag(value.isPreview)
        || isTrueFlag(value.isMock)
        || isTrueFlag(value.hidden)
    ) {
        return false;
    }

    const status = normalizeText(
        value.status,
    ).toLowerCase();

    return ![
        'draft',
        'unpublished',
        'archived',
        'disabled',
        'hidden',
        'inactive',
    ].includes(status);
}

/* =========================================================
   7. AUTHORITATIVE DOCUMENT ASSERTION

   The document must already have passed the
   repository and main Content service checks.

   Never infer publication from the existence
   of a footer JSON object.
========================================================= */

export function assertPublishedFooterDocument(
    document,
) {
    assertFooterServiceEnabled();

    if (
        !isPlainObject(document)
        || document.pageKey !== 'footer'
        || !isPlainObject(document.content)
    ) {
        throw new FooterServiceError(
            'The footer document is invalid.',
            FOOTER_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    if (
        document.status !== 'published'
        || document.published !== true
        || document.isMock !== false
        || document.isPreview !== false
        || !isFooterItemVisible(document)
    ) {
        throw new FooterServiceError(
            'The footer document is not publicly available.',
            FOOTER_SERVICE_ERROR_CODES.PUBLICATION_REQUIRED,
        );
    }

    return document;
}

/* =========================================================
   8. URL SAFETY HELPERS
========================================================= */


/* =========================================================
   9. INTERNAL URL NORMALIZATION

   Permit:
   /books
   /programs
   /privacy-policy
   /contact?category=general
   #top

   Reject protocol-relative and malformed URLs.
========================================================= */

export function normalizeFooterInternalUrl(value) {
    return normalizeContentInternalUrl(
        value,
        {
            allowFragment: true,
            maxLength: FOOTER_SERVICE_LIMITS.MAX_URL_LENGTH,
        },
    );
}

/* =========================================================
   10. EXTERNAL URL NORMALIZATION

   Only HTTP and HTTPS destinations.

   Credentials embedded in URLs are rejected.
========================================================= */

export function normalizeFooterExternalUrl(value) {
    return normalizeContentExternalUrl(
        value,
        {
            httpsOnly: false,
            maxLength: FOOTER_SERVICE_LIMITS.MAX_URL_LENGTH,
        },
    );
}

/* =========================================================
   11. EMAIL NORMALIZATION
========================================================= */

export function normalizeFooterEmail(value) {
    return normalizeContentEmail(value);
}

/* =========================================================
   12. TELEPHONE NORMALIZATION

   Preserve display formatting separately.

   The normalized telephone destination contains
   only digits and an optional leading plus sign.
========================================================= */

export function normalizeFooterTelephone(value) {
    return normalizeContentTelephone(value);
}

/* =========================================================
   13. CONTACT URL NORMALIZATION

   Do not permit arbitrary mailto parameters,
   injected headers or telephone instructions.
========================================================= */

export function normalizeFooterContactUrl(value) {
    return normalizeContentContactUrl(value);
}

/* =========================================================
   14. PUBLIC FOOTER DESTINATION NORMALIZATION

   Unsupported schemes are rejected, including:
   javascript:
   data:
   file:
   vbscript:
   blob:
========================================================= */

export function normalizeFooterUrl(value) {
    return (
        normalizeFooterInternalUrl(value)
        ?? normalizeFooterExternalUrl(value)
        ?? normalizeFooterContactUrl(value)
    );
}

/* =========================================================
   15. EXTERNAL DESTINATION IDENTIFICATION
========================================================= */

export function isExternalFooterUrl(value) {
    return (
        normalizeFooterExternalUrl(value)
        !== null
    );
}

/* =========================================================
   16. STABLE DISPLAY ORDER

   Use explicit sortOrder where present.

   Otherwise preserve the original JSON order.

   Do not manufacture database ordering fields.
========================================================= */

function getFooterItemSortOrder(value) {
    if (!isPlainObject(value)) {
        return null;
    }

    const order =
        value.sortOrder
        ?? value.sort_order
        ?? value.order;

    if (
        typeof order !== 'number'
        && typeof order !== 'string'
    ) {
        return null;
    }

    if (
        typeof order === 'string'
        && !order.trim()
    ) {
        return null;
    }

    const normalized = Number(order);

    return Number.isSafeInteger(normalized)
        ? normalized
        : null;
}

export function sortFooterItems(items) {
    if (!Array.isArray(items)) {
        return [];
    }

    return items
        .map((item, index) => ({
            item,
            index,
            order: getFooterItemSortOrder(item),
        }))
        .sort((first, second) => {
            const firstOrder =
                first.order ?? first.index;

            const secondOrder =
                second.order ?? second.index;

            return (
                firstOrder - secondOrder
                || first.index - second.index
            );
        })
        .map(({ item }) => item);
}

/* =========================================================
   17. UNSAFE PROPERTY PROTECTION
========================================================= */

const UNSAFE_PROPERTY_NAMES = new Set([
    '__proto__',
    'prototype',
    'constructor',
]);

const PRIVATE_PROPERTY_NAMES = new Set([
    'password',
    'passwordhash',
    'accesstoken',
    'refreshtoken',
    'sessiontoken',
    'sessionsecret',
    'previewtoken',
    'previewsecret',
    'csrfsecret',
    'apikey',
    'clientsecret',
    'privatekey',
    'internalnotes',
    'adminnotes',
    'draftcontent',
    'unpublishedcontent',
    'rawrecord',
    'repositoryinput',
    'databaseerror',
    'stack',
]);

/* =========================================================
   18. DESTINATION PROPERTY RECOGNITION

   These are defensive JSON normalization
   conventions, not database columns.

   Preserve whichever property names are
   actually present in the published document.
========================================================= */

const DESTINATION_PROPERTY_NAMES = new Set([
    'href',
    'url',
    'path',
    'link',
    'destination',
    'targeturl',
    'imageurl',
    'logourl',
    'iconurl',
    'src',
]);

function isDestinationProperty(key) {
    return DESTINATION_PROPERTY_NAMES.has(
        normalizePropertyName(key),
    );
}

/* =========================================================
   19. FOOTER LINK IDENTIFICATION
========================================================= */

function hasLinkDestination(value) {
    if (!isPlainObject(value)) {
        return false;
    }

    return [
        'href',
        'url',
        'path',
        'link',
        'destination',
        'targetUrl',
    ].some(
        (key) =>
            hasOwn(value, key)
            && typeof value[key] === 'string',
    );
}

function hasValidLinkDestination(value) {
    return [
        value.href,
        value.url,
        value.path,
        value.link,
        value.destination,
        value.targetUrl,
    ].some(
        (destination) =>
            typeof destination === 'string'
            && normalizeFooterUrl(destination) !== null,
    );
}

/* =========================================================
   20. LINK PRESENTATION NORMALIZATION

   Preserve the original label and destination
   property names.

   Only normalize target and relationship
   attributes when those fields already exist.
========================================================= */

function normalizeLinkPresentation(value) {
    const destinations = [
        value.href,
        value.url,
        value.path,
        value.link,
        value.destination,
        value.targetUrl,
    ];

    const external = destinations.some(
        isExternalFooterUrl,
    );

    if (hasOwn(value, 'openInNewTab')) {
        value.openInNewTab =
            external
            && value.openInNewTab === true;
    }

    if (hasOwn(value, 'target')) {
        value.target =
            external && value.target === '_blank'
                ? '_blank'
                : '_self';
    }

    if (value.target === '_blank') {
        value.rel = 'noopener noreferrer';
    } else if (hasOwn(value, 'rel')) {
        const rel = normalizeText(value.rel);

        value.rel = rel
            .split(/\s+/)
            .filter(
                (token) => [
                    'nofollow',
                    'noopener',
                    'noreferrer',
                    'external',
                    'sponsored',
                    'ugc',
                ].includes(token),
            )
            .join(' ');
    }

    return value;
}

/* =========================================================
   21. RECURSIVE FOOTER JSON NORMALIZATION

   - Preserve existing public property names.
   - Remove explicitly hidden objects.
   - Reject unsafe JSON structures.
   - Remove prohibited destination values.
   - Preserve ordering where no explicit
     ordering information exists.
========================================================= */

const OMIT_VALUE = Symbol('omit-footer-value');

function normalizeFooterValue(
    value,
    state,
    depth = 0,
    propertyName = null,
) {
    state.nodes += 1;

    if (
        depth > FOOTER_SERVICE_LIMITS.MAX_JSON_DEPTH
        || state.nodes > FOOTER_SERVICE_LIMITS.MAX_JSON_NODES
    ) {
        throw new FooterServiceError(
            'The footer exceeds supported structural limits.',
            FOOTER_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    if (value === null) {
        return null;
    }

    if (typeof value === 'string') {
        if (
            propertyName !== null
            && isDestinationProperty(propertyName)
        ) {
            return (
                normalizeFooterUrl(value)
                ?? OMIT_VALUE
            );
        }

        return value;
    }

    if (typeof value === 'boolean') {
        return value;
    }

    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            throw new FooterServiceError(
                'The footer contains an invalid number.',
                FOOTER_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
            );
        }

        return value;
    }

    if (
        !Array.isArray(value)
        && !isPlainObject(value)
    ) {
        throw new FooterServiceError(
            'The footer contains an unsupported value.',
            FOOTER_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
        );
    }

    if (state.ancestors.has(value)) {
        throw new FooterServiceError(
            'The footer contains a circular reference.',
            FOOTER_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
        );
    }

    state.ancestors.add(value);

    try {
        if (Array.isArray(value)) {
            const normalizedItems = [];

            for (const item of value) {
                const normalized = normalizeFooterValue(
                    item,
                    state,
                    depth + 1,
                    propertyName,
                );

                if (normalized !== OMIT_VALUE) {
                    normalizedItems.push(normalized);
                }
            }

            if (
                normalizedItems.some(
                    (item) =>
                        getFooterItemSortOrder(item)
                        !== null,
                )
            ) {
                return sortFooterItems(
                    normalizedItems,
                );
            }

            return normalizedItems;
        }

        if (!isFooterItemVisible(value)) {
            return OMIT_VALUE;
        }

        const output = {};

        for (
            const [key, child]
            of Object.entries(value)
        ) {
            if (UNSAFE_PROPERTY_NAMES.has(key)) {
                throw new FooterServiceError(
                    'The footer contains an unsafe property.',
                    FOOTER_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
                );
            }

            if (
                PRIVATE_PROPERTY_NAMES.has(
                    normalizePropertyName(key),
                )
            ) {
                continue;
            }

            const normalized = normalizeFooterValue(
                child,
                state,
                depth + 1,
                key,
            );

            if (normalized !== OMIT_VALUE) {
                output[key] = normalized;
            }
        }

        if (hasLinkDestination(value)) {
            if (!hasValidLinkDestination(output)) {
                return OMIT_VALUE;
            }

            return normalizeLinkPresentation(
                output,
            );
        }

        return output;
    } finally {
        state.ancestors.delete(value);
    }
}

/* =========================================================
   22. BOUNDED JSON SERIALIZATION
========================================================= */

function serializeBoundedFooterJson(value) {
    let serialized;

    try {
        serialized = JSON.stringify(value);
    } catch {
        throw new FooterServiceError(
            'The footer could not be serialized.',
            FOOTER_SERVICE_ERROR_CODES.INVALID_RESPONSE,
        );
    }

    if (
        typeof serialized !== 'string'
        || Buffer.byteLength(serialized, 'utf8')
        > FOOTER_SERVICE_LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw new FooterServiceError(
            'The footer exceeds its supported response size.',
            FOOTER_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    return JSON.parse(serialized);
}

/* =========================================================
   23. PUBLIC FOOTER CONTENT NORMALIZATION
========================================================= */

export function normalizeFooterContent(value) {
    if (
        !isPlainObject(value)
        || !isFooterItemVisible(value)
    ) {
        throw new FooterServiceError(
            'The footer content is invalid or unavailable.',
            FOOTER_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    const normalized = normalizeFooterValue(
        value,
        {
            nodes: 0,
            ancestors: new WeakSet(),
        },
    );

    if (!isPlainObject(normalized)) {
        throw new FooterServiceError(
            'The normalized footer content is invalid.',
            FOOTER_SERVICE_ERROR_CODES.INVALID_RESPONSE,
        );
    }

    return serializeBoundedFooterJson(
        normalized,
    );
}

/* =========================================================
   24. FOOTER LINK NORMALIZATION

   Internal helper for dedicated link collections.

   Do not introduce new public endpoints.
========================================================= */

export function normalizeFooterLink(value) {
    if (
        !isPlainObject(value)
        || !isFooterItemVisible(value)
        || !hasLinkDestination(value)
    ) {
        return null;
    }

    const normalized = normalizeFooterValue(
        value,
        {
            nodes: 0,
            ancestors: new WeakSet(),
        },
    );

    if (
        normalized === OMIT_VALUE
        || !isPlainObject(normalized)
        || !hasValidLinkDestination(normalized)
    ) {
        return null;
    }

    return serializeBoundedFooterJson(
        normalized,
    );
}

/* =========================================================
   25. FOOTER LINK COLLECTION NORMALIZATION
========================================================= */

export function normalizeFooterLinks(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    return sortFooterItems(
        values
            .map(normalizeFooterLink)
            .filter(Boolean),
    );
}

/* =========================================================
   26. FOOTER LINK GROUP NORMALIZATION

   Preserve group properties and nested
   collections using the existing JSON structure.
========================================================= */

export function normalizeFooterLinkGroup(value) {
    if (
        !isPlainObject(value)
        || !isFooterItemVisible(value)
    ) {
        return null;
    }

    return normalizeFooterContent(value);
}

export function normalizeFooterLinkGroups(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    return sortFooterItems(
        values
            .map(normalizeFooterLinkGroup)
            .filter(Boolean),
    );
}

/* =========================================================
   27. SOCIAL LINK NORMALIZATION

   Social destinations must be external
   HTTP or HTTPS URLs.

   Do not manufacture social profiles.
========================================================= */

export function normalizeFooterSocialLinks(values) {
    return normalizeFooterLinks(values)
        .filter((link) => {
            const destinations = [
                link.href,
                link.url,
                link.path,
                link.link,
                link.destination,
                link.targetUrl,
            ].filter(
                (value) => typeof value === 'string',
            );

            return (
                destinations.length > 0
                && destinations.every(
                    isExternalFooterUrl,
                )
            );
        });
}

/* =========================================================
   28. LEGAL LINK NORMALIZATION

   Legal links may reference internal or
   external published policy locations.

   This helper validates destinations only.

   It does not establish that a linked legal
   document exists or is currently published.
========================================================= */

export function normalizeFooterLegalLinks(values) {
    return normalizeFooterLinks(values)
        .filter((link) => {
            const destinations = [
                link.href,
                link.url,
                link.path,
                link.link,
                link.destination,
                link.targetUrl,
            ].filter(
                (value) => typeof value === 'string',
            );

            return (
                destinations.length > 0
                && destinations.every(
                    (value) =>
                        normalizeFooterInternalUrl(value)
                        !== null
                        || normalizeFooterExternalUrl(value)
                        !== null,
                )
            );
        });
}

/* =========================================================
   29. CONTACT INFORMATION NORMALIZATION

   Preserve configured contact information.

   Validate recognized email and telephone
   fields without inventing contact details.
========================================================= */

export function normalizeFooterContactInformation(
    value,
) {
    if (
        !isPlainObject(value)
        || !isFooterItemVisible(value)
    ) {
        return null;
    }

    const contact = normalizeFooterContent(value);

    if (
        typeof contact.email === 'string'
        && !normalizeFooterEmail(contact.email)
    ) {
        delete contact.email;
    }

    for (const key of [
        'phone',
        'telephone',
        'phoneNumber',
    ]) {
        if (
            typeof contact[key] === 'string'
            && !normalizeFooterTelephone(contact[key])
        ) {
            delete contact[key];
        }
    }

    return contact;
}

/* =========================================================
   30. FOOTER DOCUMENT CONTENT EXTRACTION

   Supported existing service representations:

   document.content.footer

   or:

   document.content

   Never use the entire database record as
   the public footer configuration.
========================================================= */

export function extractFooterDocumentContent(document) {
    assertPublishedFooterDocument(document);

    const source =
        Object.prototype.hasOwnProperty.call(
            document.content,
            'footer',
        )
            ? document.content.footer
            : document.content;

    if (
        !source
        || typeof source !== 'object'
        || Array.isArray(source)
        || !isFooterItemVisible(source)
    ) {
        throw new ApiError(
            404,
            'The stored footer configuration is unavailable.',
            {
                code: 'FOOTER_CONTENT_NOT_FOUND',
            },
        );
    }

    return source;
}

/* =========================================================
   31. RECOGNIZED FOOTER COLLECTIONS

   Normalize these fields only when they are
   actually present in the stored JSON.

   They are optional conventions pending
   verification against the Footer component.

   Do not add missing fields or empty default
   groups to the published document.
========================================================= */

function normalizeRecognizedFooterCollections(
    footer,
) {
    for (const key of [
        'links',
        'quickLinks',
    ]) {
        if (Array.isArray(footer[key])) {
            footer[key] = normalizeFooterLinks(
                footer[key],
            );
        }
    }

    for (const key of [
        'columns',
        'groups',
        'linkGroups',
    ]) {
        if (Array.isArray(footer[key])) {
            footer[key] = normalizeFooterLinkGroups(
                footer[key],
            );
        }
    }

    if (Array.isArray(footer.socialLinks)) {
        footer.socialLinks = normalizeFooterSocialLinks(
            footer.socialLinks,
        );
    }

    if (Array.isArray(footer.legalLinks)) {
        footer.legalLinks = normalizeFooterLegalLinks(
            footer.legalLinks,
        );
    }

    for (const key of [
        'contact',
        'contactInformation',
    ]) {
        if (isPlainObject(footer[key])) {
            const contact =
                normalizeFooterContactInformation(
                    footer[key],
                );

            if (contact === null) {
                delete footer[key];
            } else {
                footer[key] = contact;
            }
        }
    }

    return footer;
}

/* =========================================================
   32. PUBLIC FOOTER RESPONSE SERIALIZATION

   Preserve the existing frontend wrapper:

   {
       footer: { ... },
       status: 'published',
       published: true,
       isMock: false,
       isPreview: false
   }

   Publication markers originate from the
   authoritative parent document.
========================================================= */

export function serializeFooterResponse(document) {
    assertPublishedFooterDocument(document);

    const source =
        extractFooterDocumentContent(document);

    const normalized =
        normalizeFooterContent(source);

    const footer =
        normalizeRecognizedFooterCollections(
            normalized,
        );

    const response = {
        footer: {
            ...footer,

            status: 'published',

            published: true,

            isMock: false,

            isPreview: false,
        },

        status: 'published',

        published: true,

        isMock: false,

        isPreview: false,
    };

    return serializeBoundedFooterJson(
        response,
    );
}

/* =========================================================
   33. BUILD PUBLIC FOOTER CONTENT

   The main Content service supplies the
   authoritative published document.

   No independent database lookup, cache,
   authentication or request validation.
========================================================= */

export function buildFooterContent(document) {
    return serializeFooterResponse(document);
}

/* =========================================================
   34. INTERNAL SERVICE CONFIGURATION

   Diagnostics only.

   Not exposed through a public API endpoint.
========================================================= */

export function getFooterServiceConfiguration() {
    return {
        enabled:
            contentConfig.enabled === true
            && contentConfig.footerEnabled === true,

        requiresPublishedDocument: true,

        publicDraftPreview: false,

        publicMutations: false,

        databaseAccess: false,

        independentCache: false,

        supportedProtocols: [
            'http:',
            'https:',
            'mailto:',
            'tel:',
        ],

        internalPathsSupported: true,

        fragmentLinksSupported: true,

        protocolRelativeUrlsSupported: false,

        embeddedUrlCredentialsSupported: false,

        visibilityFiltering: true,

        stableOrdering: true,

        htmlSanitization: false,

        externalDestinationVerification: false,

        linkedLegalPublicationVerification: false,

        runtimeVerified: false,

        limits: {
            ...FOOTER_SERVICE_LIMITS,
        },
    };
}

/* =========================================================
   35. DEFAULT SERVICE EXPORT
========================================================= */

const footerService = Object.freeze({
    assertFooterServiceEnabled,

    assertPublishedFooterDocument,

    isFooterItemVisible,

    normalizeFooterInternalUrl,

    normalizeFooterExternalUrl,

    normalizeFooterContactUrl,

    normalizeFooterUrl,

    normalizeFooterEmail,

    normalizeFooterTelephone,

    isExternalFooterUrl,

    sortFooterItems,

    normalizeFooterContent,

    normalizeFooterLink,

    normalizeFooterLinks,

    normalizeFooterLinkGroup,

    normalizeFooterLinkGroups,

    normalizeFooterSocialLinks,

    normalizeFooterLegalLinks,

    normalizeFooterContactInformation,

    extractFooterDocumentContent,

    serializeFooterResponse,

    buildFooterContent,
});

export default footerService;
