import {
    contentConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    normalizeContentInternalUrl,
    normalizeContentExternalUrl,
} from './content-url.utils.js';

/* =========================================================
   SUE — NAVIGATION SERVICE

   File:
   src/modules/content/navigation.service.js

   Responsibilities:
   - Published navigation document enforcement
   - Navigation visibility
   - Nested menu normalization
   - Internal and external destination validation
   - Stable menu ordering
   - Desktop and mobile configuration preservation
   - Bounded public response serialization

   No direct database queries.
   No independent cache.
   No imports from content.service.js.
   No public editing or preview functionality.
========================================================= */

/* =========================================================
   1. SERVICE LIMITS
========================================================= */

export const NAVIGATION_SERVICE_LIMITS = Object.freeze({
    MAX_JSON_DEPTH: 24,

    MAX_JSON_NODES: 10000,

    MAX_ARRAY_ITEMS: 500,

    MAX_RESPONSE_BYTES: 512 * 1024,
});

/* =========================================================
   2. ERROR CODES
========================================================= */

export const NAVIGATION_SERVICE_ERROR_CODES = Object.freeze({
    CONTENT_DISABLED:
        'CONTENT_DISABLED',

    NAVIGATION_DISABLED:
        'NAVIGATION_CONTENT_DISABLED',

    INVALID_DOCUMENT:
        'INVALID_NAVIGATION_DOCUMENT',

    PUBLICATION_REQUIRED:
        'NAVIGATION_PUBLICATION_REQUIRED',

    INVALID_CONTENT:
        'INVALID_NAVIGATION_CONTENT',

    INVALID_RESPONSE:
        'INVALID_NAVIGATION_RESPONSE',

    UNSAFE_CONTENT:
        'UNSAFE_NAVIGATION_CONTENT',

    RESPONSE_TOO_LARGE:
        'NAVIGATION_RESPONSE_TOO_LARGE',
});

/* =========================================================
   3. SERVICE ERROR CLASS
========================================================= */

export class NavigationServiceError extends ApiError {
    constructor(
        message,
        code = NAVIGATION_SERVICE_ERROR_CODES.INVALID_CONTENT,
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

        this.name = 'NavigationServiceError';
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

/* =========================================================
   5. FEATURE GUARDS
========================================================= */

export function assertNavigationServiceEnabled() {
    if (contentConfig.enabled !== true) {
        throw new NavigationServiceError(
            'Dynamic website content is unavailable.',
            NAVIGATION_SERVICE_ERROR_CODES.CONTENT_DISABLED,
            503,
        );
    }

    if (contentConfig.navigationEnabled !== true) {
        throw new NavigationServiceError(
            'Dynamic navigation is unavailable.',
            NAVIGATION_SERVICE_ERROR_CODES.NAVIGATION_DISABLED,
            503,
        );
    }

    return true;
}

/* =========================================================
   6. NAVIGATION VISIBILITY
========================================================= */

const POSITIVE_VISIBILITY_FLAGS = Object.freeze([
    'enabled',
    'visible',
    'published',
    'isPublished',
    'is_published',
    'isVisible',
    'is_visible',
    'isActive',
    'is_active',
]);

const NEGATIVE_VISIBILITY_FLAGS = Object.freeze([
    'hidden',
    'isHidden',
    'isDraft',
    'isPreview',
    'isMock',
]);

const NONPUBLIC_STATUSES = new Set([
    'draft',
    'unpublished',
    'archived',
    'disabled',
    'hidden',
    'inactive',
    'deleted',
]);

export function isNavigationItemVisible(value) {
    if (!isPlainObject(value)) {
        return false;
    }

    for (const key of POSITIVE_VISIBILITY_FLAGS) {
        if (
            hasOwn(value, key)
            && isFalseFlag(value[key])
        ) {
            return false;
        }
    }

    for (const key of NEGATIVE_VISIBILITY_FLAGS) {
        if (
            hasOwn(value, key)
            && isTrueFlag(value[key])
        ) {
            return false;
        }
    }

    const status = normalizeText(
        value.status,
    ).toLowerCase();

    return !NONPUBLIC_STATUSES.has(status);
}

/* =========================================================
   7. AUTHORITATIVE DOCUMENT ENFORCEMENT

   The main Content service must supply a
   repository-backed published document.

   Publication flags alone do not establish
   database provenance.
========================================================= */

export function assertPublishedNavigationDocument(
    document,
) {
    assertNavigationServiceEnabled();

    if (
        !isPlainObject(document)

        || document.pageKey !== 'navigation'

        || !isPlainObject(document.content)
    ) {
        throw new NavigationServiceError(
            'The navigation document is invalid.',
            NAVIGATION_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    if (
        document.status !== 'published'

        || document.published !== true

        || document.isMock !== false

        || document.isPreview !== false

        || !isNavigationItemVisible(document)
    ) {
        throw new NavigationServiceError(
            'The navigation document is not publicly available.',
            NAVIGATION_SERVICE_ERROR_CODES.PUBLICATION_REQUIRED,
        );
    }

    return document;
}

/* =========================================================
   8. SHARED URL VALIDATION

   Reuse existing Footer URL validators.

   This prevents maintaining another independent
   implementation of HTTP and internal URL rules.

   Navigation accepts internal paths, fragments
   and external HTTP/HTTPS destinations.
========================================================= */

export function normalizeNavigationInternalUrl(value) {
    return normalizeContentInternalUrl(
        value,
        {
            allowFragment: true,
        },
    );
}

export function normalizeNavigationExternalUrl(value) {
    return normalizeContentExternalUrl(
        value,
        {
            httpsOnly: false,
        },
    );
}

export function normalizeNavigationUrl(value) {
    return (
        normalizeNavigationInternalUrl(value)
        ?? normalizeNavigationExternalUrl(value)
    );
}

export function isExternalNavigationUrl(value) {
    return normalizeNavigationExternalUrl(value) !== null;
}

/* =========================================================
   9. DESTINATION PROPERTY RECOGNITION

   These are defensive JSON conventions,
   not additional database columns.

   Preserve existing property names.
========================================================= */

const LINK_DESTINATION_PROPERTIES = new Set([
    'href',
    'url',
    'path',
    'to',
    'link',
    'destination',
    'targeturl',
]);

const MEDIA_DESTINATION_PROPERTIES = new Set([
    'src',
    'imageurl',
    'iconurl',
    'logourl',
]);

function isLinkDestinationProperty(key) {
    return LINK_DESTINATION_PROPERTIES.has(
        normalizePropertyName(key),
    );
}

function isMediaDestinationProperty(key) {
    return MEDIA_DESTINATION_PROPERTIES.has(
        normalizePropertyName(key),
    );
}

function isDestinationProperty(key) {
    return (
        isLinkDestinationProperty(key)
        || isMediaDestinationProperty(key)
    );
}

/* =========================================================
   10. NAVIGATION LINK DESTINATIONS
========================================================= */

function getNavigationDestinations(value) {
    if (!isPlainObject(value)) {
        return [];
    }

    return Object.entries(value)
        .filter(
            ([key, destination]) =>
                isLinkDestinationProperty(key)
                && typeof destination === 'string',
        )
        .map(
            ([, destination]) => destination,
        );
}

function hasValidNavigationDestination(value) {
    const destinations =
        getNavigationDestinations(value);

    return (
        destinations.length > 0

        && destinations.every(
            (destination) =>
                normalizeNavigationUrl(destination)
                !== null,
        )
    );
}

/* =========================================================
   11. LINK PRESENTATION

   Preserve existing presentation properties.

   Prevent unsupported target values and
   enforce safe relationship attributes for
   external links opening in a new tab.
========================================================= */

function normalizeNavigationLinkPresentation(value) {
    const destinations =
        getNavigationDestinations(value);

    const external =
        destinations.length > 0
        && destinations.every(
            isExternalNavigationUrl,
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

    if (
        value.target === '_blank'
        || value.openInNewTab === true
    ) {
        value.rel = 'noopener noreferrer';
    } else if (hasOwn(value, 'rel')) {
        const allowed = new Set([
            'noopener',
            'noreferrer',
            'nofollow',
            'external',
            'sponsored',
            'ugc',
        ]);

        value.rel = [
            ...new Set(
                normalizeText(value.rel)
                    .split(/\s+/)
                    .filter(
                        (token) => allowed.has(token),
                    ),
            ),
        ].join(' ');
    }

    return value;
}

/* =========================================================
   12. STABLE NAVIGATION ORDERING
========================================================= */

function getNavigationSortOrder(value) {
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

export function sortNavigationItems(items) {
    if (!Array.isArray(items)) {
        return [];
    }

    return items
        .map((item, index) => ({
            item,

            index,

            order: getNavigationSortOrder(item),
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
   13. PRIVATE AND UNSAFE PROPERTIES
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
    'sessionid',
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
   14. NESTED MENU PROPERTY CONVENTIONS

   These conventions support existing nested
   JSON structures without creating new fields.

   The exact Header component schema still
   requires verification.
========================================================= */

const MENU_COLLECTION_PROPERTIES = new Set([
    'items',
    'links',
    'children',
    'menuitems',
    'submenu',
    'submenus',
    'sublinks',
    'dropdownitems',
    'groups',
    'columns',
    'menus',
]);

function isMenuCollectionProperty(key) {
    if (key === null) {
        return false;
    }

    return MENU_COLLECTION_PROPERTIES.has(
        normalizePropertyName(key),
    );
}

function hasNestedNavigationItems(value) {
    if (!isPlainObject(value)) {
        return false;
    }

    return Object.entries(value).some(
        ([key, child]) =>
            isMenuCollectionProperty(key)
            && Array.isArray(child)
            && child.length > 0,
    );
}

/* =========================================================
   15. SAFE PROPERTY ACCESS

   JSON documents should contain data properties,
   not executable getters or setters.
========================================================= */

function getSafeObjectEntries(value) {
    const entries = [];

    for (const key of Object.keys(value)) {
        const descriptor =
            Object.getOwnPropertyDescriptor(
                value,
                key,
            );

        if (
            !descriptor
            || !hasOwn(descriptor, 'value')
        ) {
            throw new NavigationServiceError(
                'The navigation contains an unsupported property.',
                NAVIGATION_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
            );
        }

        entries.push([
            key,
            descriptor.value,
        ]);
    }

    return entries;
}

/* =========================================================
   16. RECURSIVE NAVIGATION NORMALIZATION
========================================================= */

const OMIT_VALUE = Symbol('omit-navigation-value');

function normalizeNavigationValue(
    value,
    state,
    depth = 0,
    propertyName = null,
) {
    state.nodes += 1;

    if (
        depth > NAVIGATION_SERVICE_LIMITS.MAX_JSON_DEPTH

        || state.nodes >
        NAVIGATION_SERVICE_LIMITS.MAX_JSON_NODES
    ) {
        throw new NavigationServiceError(
            'The navigation exceeds supported structural limits.',
            NAVIGATION_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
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
                normalizeNavigationUrl(value)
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
            throw new NavigationServiceError(
                'The navigation contains an invalid number.',
                NAVIGATION_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
            );
        }

        return value;
    }

    if (
        !Array.isArray(value)
        && !isPlainObject(value)
    ) {
        throw new NavigationServiceError(
            'The navigation contains an unsupported value.',
            NAVIGATION_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
        );
    }

    if (state.ancestors.has(value)) {
        throw new NavigationServiceError(
            'The navigation contains a circular reference.',
            NAVIGATION_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
        );
    }

    state.ancestors.add(value);

    try {
        if (Array.isArray(value)) {
            if (
                value.length >
                NAVIGATION_SERVICE_LIMITS.MAX_ARRAY_ITEMS
            ) {
                throw new NavigationServiceError(
                    'The navigation collection is too large.',
                    NAVIGATION_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
                );
            }

            const items = [];

            for (const item of value) {
                const normalized =
                    normalizeNavigationValue(
                        item,
                        state,
                        depth + 1,
                        propertyName,
                    );

                if (normalized !== OMIT_VALUE) {
                    items.push(normalized);
                }
            }

            if (
                isMenuCollectionProperty(propertyName)

                && items.some(
                    (item) =>
                        getNavigationSortOrder(item)
                        !== null,
                )
            ) {
                return sortNavigationItems(items);
            }

            return items;
        }

        const entries = getSafeObjectEntries(value);

        if (!isNavigationItemVisible(value)) {
            return OMIT_VALUE;
        }

        const output = {};

        let hadLinkDestination = false;

        for (const [key, child] of entries) {
            if (UNSAFE_PROPERTY_NAMES.has(key)) {
                throw new NavigationServiceError(
                    'The navigation contains an unsafe property.',
                    NAVIGATION_SERVICE_ERROR_CODES.UNSAFE_CONTENT,
                );
            }

            if (
                PRIVATE_PROPERTY_NAMES.has(
                    normalizePropertyName(key),
                )
            ) {
                continue;
            }

            if (
                isLinkDestinationProperty(key)
                && typeof child === 'string'
            ) {
                hadLinkDestination = true;
            }

            const normalized =
                normalizeNavigationValue(
                    child,
                    state,
                    depth + 1,
                    key,
                );

            if (normalized !== OMIT_VALUE) {
                output[key] = normalized;
            }
        }

        if (hadLinkDestination) {
            if (!hasValidNavigationDestination(output)) {
                /*
                 * A parent menu with valid nested
                 * links may remain as a non-link
                 * grouping container.
                 */

                if (!hasNestedNavigationItems(output)) {
                    return OMIT_VALUE;
                }

                for (const key of Object.keys(output)) {
                    if (isLinkDestinationProperty(key)) {
                        delete output[key];
                    }
                }
            }

            return normalizeNavigationLinkPresentation(
                output,
            );
        }

        return output;
    } finally {
        state.ancestors.delete(value);
    }
}

/* =========================================================
   17. BOUNDED JSON SERIALIZATION
========================================================= */

function serializeBoundedNavigationJson(value) {
    let serialized;

    try {
        serialized = JSON.stringify(value);
    } catch {
        throw new NavigationServiceError(
            'The navigation could not be serialized.',
            NAVIGATION_SERVICE_ERROR_CODES.INVALID_RESPONSE,
        );
    }

    if (
        typeof serialized !== 'string'

        || Buffer.byteLength(serialized, 'utf8') >
        NAVIGATION_SERVICE_LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw new NavigationServiceError(
            'The navigation exceeds its supported response size.',
            NAVIGATION_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    return JSON.parse(serialized);
}

/* =========================================================
   18. NAVIGATION CONTENT NORMALIZATION

   Accept:
   - Navigation configuration objects
   - Navigation item arrays

   Arrays are normalized to the confirmed
   frontend items wrapper.
========================================================= */

export function normalizeNavigationContent(value) {
    if (
        !isPlainObject(value)
        && !Array.isArray(value)
    ) {
        throw new NavigationServiceError(
            'The navigation configuration is invalid.',
            NAVIGATION_SERVICE_ERROR_CODES.INVALID_CONTENT,
        );
    }

    const source = Array.isArray(value)
        ? {
            items: value,
        }
        : value;

    const normalized =
        normalizeNavigationValue(
            source,
            {
                nodes: 0,

                ancestors: new WeakSet(),
            },
        );

    if (!isPlainObject(normalized)) {
        throw new NavigationServiceError(
            'The navigation configuration is unavailable.',
            NAVIGATION_SERVICE_ERROR_CODES.INVALID_CONTENT,
        );
    }

    if (
        hasOwn(normalized, 'items')
        && !Array.isArray(normalized.items)
    ) {
        throw new NavigationServiceError(
            'The navigation items are invalid.',
            NAVIGATION_SERVICE_ERROR_CODES.INVALID_CONTENT,
        );
    }

    return serializeBoundedNavigationJson(
        normalized,
    );
}

/* =========================================================
   19. INDIVIDUAL NAVIGATION ITEM NORMALIZATION
========================================================= */

export function normalizeNavigationItem(value) {
    if (!isPlainObject(value)) {
        return null;
    }

    const normalized =
        normalizeNavigationValue(
            value,
            {
                nodes: 0,

                ancestors: new WeakSet(),
            },
        );

    if (!isPlainObject(normalized)) {
        return null;
    }

    return serializeBoundedNavigationJson(
        normalized,
    );
}

/* =========================================================
   20. NAVIGATION COLLECTION NORMALIZATION
========================================================= */

export function normalizeNavigationItems(values) {
    if (!Array.isArray(values)) {
        throw new NavigationServiceError(
            'The navigation collection is invalid.',
            NAVIGATION_SERVICE_ERROR_CODES.INVALID_CONTENT,
        );
    }

    const normalized =
        normalizeNavigationContent({
            items: values,
        });

    return normalized.items;
}

/* =========================================================
   21. NESTED MENU NORMALIZATION

   Internal helper only.

   Preserve menu nesting without manufacturing
   children, links or submenu properties.
========================================================= */

export function normalizeNavigationMenu(value) {
    if (Array.isArray(value)) {
        return normalizeNavigationItems(value);
    }

    return normalizeNavigationContent(value);
}

/* =========================================================
   22. DESKTOP AND MOBILE CONFIGURATION

   Device-specific configurations are preserved
   when present in the authoritative document.

   No device detection, viewport-based filtering
   or separate desktop/mobile endpoints.

   The frontend determines which configuration
   it can render.
========================================================= */

export function normalizeNavigationDeviceConfiguration(
    value,
) {
    return normalizeNavigationMenu(value);
}

/* =========================================================
   23. DOCUMENT CONTENT EXTRACTION

   Supported storage representations:

   document.content.navigation

   or:

   document.content

   An explicitly present invalid navigation
   wrapper must not fall back to unrelated
   document content.
========================================================= */

export function extractNavigationDocumentContent(document) {
    assertPublishedNavigationDocument(document);

    const source =
        Object.prototype.hasOwnProperty.call(
            document.content,
            'navigation',
        )
            ? document.content.navigation
            : document.content;

    if (
        !source
        || typeof source !== 'object'
    ) {
        throw new ApiError(
            404,
            'The stored navigation configuration is unavailable.',
            {
                code: 'NAVIGATION_CONTENT_NOT_FOUND',
            },
        );
    }

    if (
        !Array.isArray(source)
        && !isNavigationItemVisible(source)
    ) {
        throw new ApiError(
            404,
            'The stored navigation configuration is unavailable.',
            {
                code: 'NAVIGATION_CONTENT_NOT_FOUND',
            },
        );
    }

    return source;
}

/* =========================================================
   24. PUBLIC NAVIGATION RESPONSE

   The frontend validates publication on both
   the response and its navigation object.

   Publication markers are derived from the
   authoritative published parent document.
========================================================= */

export function serializeNavigationResponse(document) {
    const source =
        extractNavigationDocumentContent(document);

    const navigation =
        normalizeNavigationContent(source);

    const response = {
        navigation: {
            ...navigation,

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

    return serializeBoundedNavigationJson(
        response,
    );
}

/* =========================================================
   25. BUILD PUBLIC NAVIGATION

   Called by the main Content service.
========================================================= */

export function buildNavigationContent(document) {
    return serializeNavigationResponse(document);
}

/* =========================================================
   26. INTERNAL SERVICE CONFIGURATION

   Diagnostics only.

   Not registered as a public endpoint.
========================================================= */

export function getNavigationServiceConfiguration() {
    return {
        enabled:
            contentConfig.enabled === true
            && contentConfig.navigationEnabled === true,

        requiresPublishedDocument: true,

        supportsNestedNavigation: true,

        preservesDeviceConfiguration: true,

        supportsDeviceSpecificEndpoints: false,

        supportsPublicDraftPreview: false,

        supportsPublicMutations: false,

        supportsInternalPaths: true,

        supportsFragmentLinks: true,

        supportsExternalHttpLinks: true,

        supportsExternalHttpsLinks: true,

        supportsContactUrlSchemes: false,

        supportsProtocolRelativeUrls: false,

        supportsEmbeddedUrlCredentials: false,

        supportsVisibilityFiltering: true,

        supportsStableOrdering: true,

        sharedUrlValidation: true,

        independentDocumentCache: false,

        databaseAccess: false,

        htmlSanitization: false,

        externalDestinationVerification: false,

        runtimeVerified: false,

        limits: {
            ...NAVIGATION_SERVICE_LIMITS,
        },
    };
}

/* =========================================================
   27. DEFAULT SERVICE EXPORT
========================================================= */

const navigationService = Object.freeze({
    assertNavigationServiceEnabled,

    assertPublishedNavigationDocument,

    isNavigationItemVisible,

    normalizeNavigationInternalUrl,

    normalizeNavigationExternalUrl,

    normalizeNavigationUrl,

    isExternalNavigationUrl,

    sortNavigationItems,

    normalizeNavigationContent,

    normalizeNavigationItem,

    normalizeNavigationItems,

    normalizeNavigationMenu,

    normalizeNavigationDeviceConfiguration,

    extractNavigationDocumentContent,

    serializeNavigationResponse,

    buildNavigationContent,

    getNavigationServiceConfiguration,
});

export default navigationService;
