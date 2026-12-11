import {
    useId,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    ArrowRight,
    CheckCircle2,
    ChevronDown,
    CircleAlert,
    ClipboardList,
    CreditCard,
    Info,
    Mail,
    MapPin,
    Phone,
    ShieldCheck,
    UserRound,
} from 'lucide-react'

import './CheckoutInformation.css'
import './EditorialCommerce.css'

/* =========================================================
   SUE — CHECKOUT INFORMATION
   ========================================================= */

const KENYAN_COUNTIES = Object.freeze([
    'Baringo',
    'Bomet',
    'Bungoma',
    'Busia',
    'Elgeyo-Marakwet',
    'Embu',
    'Garissa',
    'Homa Bay',
    'Isiolo',
    'Kajiado',
    'Kakamega',
    'Kericho',
    'Kiambu',
    'Kilifi',
    'Kirinyaga',
    'Kisii',
    'Kisumu',
    'Kitui',
    'Kwale',
    'Laikipia',
    'Lamu',
    'Machakos',
    'Makueni',
    'Mandera',
    'Marsabit',
    'Meru',
    'Migori',
    'Mombasa',
    'Murang’a',
    'Nairobi',
    'Nakuru',
    'Nandi',
    'Narok',
    'Nyamira',
    'Nyandarua',
    'Nyeri',
    'Samburu',
    'Siaya',
    'Taita-Taveta',
    'Tana River',
    'Tharaka-Nithi',
    'Trans Nzoia',
    'Turkana',
    'Uasin Gishu',
    'Vihiga',
    'Wajir',
    'West Pokot',
])

const DEFAULT_COUNTRIES = [
    {
        code: 'KE',
        name: 'Kenya',
        enabled: true,
    },
]

const EMPTY_CUSTOMER = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
}

const EMPTY_ADDRESS = {
    country: 'KE',
    county: '',
    city: '',
    area: '',
    addressLine1: '',
    addressLine2: '',
    postalCode: '',
    landmark: '',
}

const DEFAULT_SETTINGS = {
    requirePhone: true,

    requireCounty: true,

    requireCity: true,

    requireArea: true,

    requireAddressLine1: true,

    requirePostalCode: false,

    showAddressLine2: true,

    showPostalCode: true,

    showLandmark: true,

    showBillingAddress: true,

    showDeliveryInstructions: true,

    showPrivacyNotice: true,

    showCustomerPrefill: true,

    lockAuthenticatedEmail: true,

    maxNotesLength: 500,

    continueLabel: 'Continue to delivery',

    contactHeading: 'Contact information',

    deliveryHeading: 'Delivery address',

    billingHeading: 'Billing information',

    instructionsHeading: 'Delivery instructions',

    privacyNotice:
        'Your information will be used to process your order, communicate order updates and arrange delivery.',
}

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function text(value) {
    return typeof value === 'string'
        ? value
        : ''
}

function trimmed(value) {
    return text(value).trim()
}

function normalizeCountryCode(value) {
    const code = trimmed(value).toUpperCase()

    return /^[A-Z]{2}$/.test(code)
        ? code
        : ''
}

function normalizeCounty(value) {
    return trimmed(value)
        .toLowerCase()
        .replace(/[’']/g, '')
        .replace(/[\s-]+/g, ' ')
}

function normalizeSettings(settings, configuration) {
    const backendSettings =
        configuration?.checkout?.informationSettings

    const result = {
        ...DEFAULT_SETTINGS,

        ...(isObject(backendSettings)
            ? backendSettings
            : {}),

        ...(isObject(settings)
            ? settings
            : {}),
    }

    /*
     * Required fields must not be hidden by
     * presentation settings.
     */

    if (result.requirePostalCode) {
        result.showPostalCode = true
    }

    const notesLength = Number(
        result.maxNotesLength
    )

    result.maxNotesLength =
        Number.isSafeInteger(notesLength)
            ? Math.min(
                1000,
                Math.max(1, notesLength)
            )
            : 500

    return result
}

/* =========================================================
   COUNTRY CONFIGURATION
   ========================================================= */

function normalizeCountries(
    countries,
    configuration
) {
    const configuredCountries =
        countries ??
        configuration?.checkout?.countries ??
        configuration?.checkout?.supportedCountries ??
        DEFAULT_COUNTRIES

    if (!Array.isArray(configuredCountries)) {
        return []
    }

    const result = new Map()

    configuredCountries.forEach((country) => {
        const source =
            typeof country === 'string'
                ? {
                    code: country,

                    name:
                        country.toUpperCase() === 'KE'
                            ? 'Kenya'
                            : country,
                }
                : country

        if (
            !isObject(source) ||
            source.enabled === false ||
            source.available === false
        ) {
            return
        }

        const code = normalizeCountryCode(
            source.code ??
            source.countryCode ??
            source.id
        )

        if (!code) {
            return
        }

        result.set(code, {
            code,

            name:
                trimmed(
                    source.name ??
                    source.label
                ) || code,
        })
    })

    return Array.from(result.values())
}

/* =========================================================
   COUNTY CONFIGURATION
   ========================================================= */

function normalizeCounties(counties) {
    if (!Array.isArray(counties)) {
        return []
    }

    const result = new Map()

    counties.forEach((county) => {
        const source =
            typeof county === 'string'
                ? {
                    value: county,
                    label: county,
                }
                : county

        if (
            !isObject(source) ||
            source.enabled === false ||
            source.available === false
        ) {
            return
        }

        const value = trimmed(
            source.value ??
            source.name ??
            source.code
        )

        const label =
            trimmed(
                source.label ??
                source.name
            ) || value

        if (!value) {
            return
        }

        result.set(value, {
            value,
            label,
        })
    })

    return Array.from(result.values())
}

/* =========================================================
   CUSTOMER NORMALIZATION
   ========================================================= */

function normalizeCustomer(customer) {
    return {
        firstName: trimmed(
            customer?.firstName
        ),

        lastName: trimmed(
            customer?.lastName
        ),

        email: trimmed(
            customer?.email
        ).toLowerCase(),

        phone: trimmed(
            customer?.phone
        ),
    }
}

function normalizeAddress(address) {
    return {
        country: normalizeCountryCode(
            address?.country
        ),

        county: trimmed(
            address?.county
        ),

        city: trimmed(
            address?.city
        ),

        area: trimmed(
            address?.area
        ),

        addressLine1: trimmed(
            address?.addressLine1
        ),

        addressLine2: trimmed(
            address?.addressLine2
        ),

        postalCode: trimmed(
            address?.postalCode
        ),

        landmark: trimmed(
            address?.landmark
        ),
    }
}

/* =========================================================
   PHONE NUMBER NORMALIZATION

   Supports common Kenyan local and international
   telephone formats.
   ========================================================= */

function normalizePhoneNumber(value, country) {
    let phone = trimmed(value)
        .replace(/[\s().-]/g, '')

    if (phone.startsWith('00')) {
        phone = `+${phone.slice(2)}`
    }

    if (country === 'KE') {
        if (/^0[17]\d{8}$/.test(phone)) {
            phone = `+254${phone.slice(1)}`
        } else if (/^254[17]\d{8}$/.test(phone)) {
            phone = `+${phone}`
        } else if (/^[17]\d{8}$/.test(phone)) {
            phone = `+254${phone}`
        }
    }

    return phone
}

function isValidPhoneNumber(value, country) {
    const phone = normalizePhoneNumber(
        value,
        country
    )

    if (country === 'KE') {
        return /^\+254[17]\d{8}$/.test(phone)
    }

    return /^\+[1-9]\d{6,14}$/.test(phone)
}

function isValidEmail(value) {
    return (
        value.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    )
}

/* =========================================================
   FIELD VALIDATION
   ========================================================= */

function validateTextField({
    value,
    required,
    label,
    maximum = 150,
}) {
    const normalized = trimmed(value)

    if (required && !normalized) {
        return `${label} is required.`
    }

    if (normalized.length > maximum) {
        return `${label} must not exceed ${maximum} characters.`
    }

    if (/[\u0000-\u001f\u007f]/.test(normalized)) {
        return `${label} contains invalid characters.`
    }

    return ''
}

/* =========================================================
   ADDRESS VALIDATION
   ========================================================= */

function validateAddress({
    address,
    prefix,
    settings,
    countries,
    counties,
}) {
    const errors = {}

    const countryAvailable = countries.some(
        (country) =>
            country.code === address.country
    )

    if (!countryAvailable) {
        errors[`${prefix}.country`] =
            'Select a supported country.'
    }

    const fields = [
        {
            key: 'county',

            label:
                address.country === 'KE'
                    ? 'County'
                    : 'State or region',

            required: settings.requireCounty,

            maximum: 100,
        },
        {
            key: 'city',
            label: 'Town or city',
            required: settings.requireCity,
            maximum: 100,
        },
        {
            key: 'area',
            label: 'Area or estate',
            required: settings.requireArea,
            maximum: 150,
        },
        {
            key: 'addressLine1',
            label: 'Street or building address',
            required: settings.requireAddressLine1,
            maximum: 250,
        },
        {
            key: 'addressLine2',
            label: 'Apartment or house number',
            required: false,
            maximum: 250,
        },
        {
            key: 'postalCode',
            label: 'Postal code',
            required: settings.requirePostalCode,
            maximum: 20,
        },
        {
            key: 'landmark',
            label: 'Landmark',
            required: false,
            maximum: 250,
        },
    ]

    fields.forEach((field) => {
        const error = validateTextField({
            value: address[field.key],

            required: field.required,

            label: field.label,

            maximum: field.maximum,
        })

        if (error) {
            errors[
                `${prefix}.${field.key}`
            ] = error
        }
    })

    if (
        address.country === 'KE' &&
        address.county &&
        !counties.some(
            (county) =>
                normalizeCounty(county.value) ===
                normalizeCounty(address.county)
        )
    ) {
        errors[`${prefix}.county`] =
            'Select an available county.'
    }

    if (
        address.country === 'KE' &&
        address.postalCode &&
        !/^\d{5}$/.test(address.postalCode)
    ) {
        errors[`${prefix}.postalCode`] =
            'Enter a valid five-digit postal code.'
    }

    return errors
}

/* =========================================================
   CHECKOUT INFORMATION VALIDATION
   ========================================================= */

function validateInformation({
    customer,
    deliveryAddress,
    billingAddress,
    billingSameAsDelivery,
    notes,
    settings,
    countries,
    counties,
    authenticatedEmail,
}) {
    const errors = {}

    const firstNameError = validateTextField({
        value: customer.firstName,

        required: true,

        label: 'First name',

        maximum: 100,
    })

    const lastNameError = validateTextField({
        value: customer.lastName,

        required: true,

        label: 'Last name',

        maximum: 100,
    })

    if (firstNameError) {
        errors['customer.firstName'] =
            firstNameError
    }

    if (lastNameError) {
        errors['customer.lastName'] =
            lastNameError
    }

    if (!customer.email) {
        errors['customer.email'] =
            'Email address is required.'
    } else if (!isValidEmail(customer.email)) {
        errors['customer.email'] =
            'Enter a valid email address.'
    }

    if (
        authenticatedEmail &&
        customer.email !== authenticatedEmail
    ) {
        errors['customer.email'] =
            'Use the email address associated with your account.'
    }

    if (
        settings.requirePhone &&
        !customer.phone
    ) {
        errors['customer.phone'] =
            'Phone number is required.'
    } else if (
        customer.phone &&
        !isValidPhoneNumber(
            customer.phone,
            deliveryAddress.country
        )
    ) {
        errors['customer.phone'] =
            'Enter a valid mobile number, including the country code where necessary.'
    }

    Object.assign(
        errors,

        validateAddress({
            address: deliveryAddress,

            prefix: 'deliveryAddress',

            settings,

            countries,

            counties,
        })
    )

    if (!billingSameAsDelivery) {
        Object.assign(
            errors,

            validateAddress({
                address: billingAddress,

                prefix: 'billingAddress',

                settings,

                countries,

                counties,
            })
        )
    }

    if (
        notes.length >
        settings.maxNotesLength
    ) {
        errors.notes =
            `Delivery instructions must not exceed ${settings.maxNotesLength} characters.`
    }

    return errors
}

/* =========================================================
   SHARED SECTION HEADING
   ========================================================= */

function SectionHeading({
    icon: Icon,
    title,
    description,
}) {
    return (
        <div className="sue-checkout-information-section-heading">
            <div className="sue-checkout-information-section-icon">
                <Icon
                    size={21}
                    strokeWidth={1.8}
                    aria-hidden="true"
                />
            </div>

            <div>
                <h3>
                    {title}
                </h3>

                {description && (
                    <p>
                        {description}
                    </p>
                )}
            </div>
        </div>
    )
}

/* =========================================================
   TEXT INPUT
   ========================================================= */

function InformationField({
    name,
    label,
    value,
    onChange,
    error,
    hint,
    required = false,
    disabled = false,
    readOnly = false,
    fullWidth = false,
    type = 'text',
    autoComplete,
    inputMode,
    placeholder,
    maxLength = 150,
    icon: Icon,
}) {
    const id = useId()

    const errorId = `${id}-error`

    const hintId = `${id}-hint`

    const describedBy = [
        hint ? hintId : '',
        error ? errorId : '',
    ]
        .filter(Boolean)
        .join(' ') || undefined

    return (
        <div
            className={[
                'sue-checkout-field',

                'sue-checkout-information-field',

                fullWidth
                    ? 'sue-checkout-field--full'
                    : '',
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <label htmlFor={id}>
                {label}

                {required ? (
                    <span
                        className="sue-checkout-information-required"
                        aria-hidden="true"
                    >
                        {' '}*
                    </span>
                ) : (
                    <span className="sue-checkout-information-optional">
                        {' '}(optional)
                    </span>
                )}
            </label>

            <div
                className={[
                    'sue-checkout-information-input-wrap',

                    Icon
                        ? 'has-icon'
                        : '',
                ]
                    .filter(Boolean)
                    .join(' ')}
            >
                {Icon && (
                    <Icon
                        size={17}
                        aria-hidden="true"
                        className="sue-checkout-information-input-icon"
                    />
                )}

                <input
                    id={id}
                    name={name}
                    type={type}
                    value={text(value)}
                    required={required}
                    disabled={disabled}
                    readOnly={readOnly}
                    autoComplete={autoComplete}
                    inputMode={inputMode}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    aria-invalid={
                        error ? true : undefined
                    }
                    aria-describedby={describedBy}
                    onChange={(event) =>
                        onChange(event.target.value)
                    }
                />
            </div>

            {hint && (
                <span
                    id={hintId}
                    className="sue-checkout-field-hint"
                >
                    {hint}
                </span>
            )}

            {error && (
                <span
                    id={errorId}
                    className="sue-checkout-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   SELECT INPUT
   ========================================================= */

function InformationSelect({
    name,
    label,
    value,
    options,
    onChange,
    error,
    required = false,
    disabled = false,
    fullWidth = false,
    autoComplete,
    placeholder = 'Select an option',
}) {
    const id = useId()

    const errorId = `${id}-error`

    return (
        <div
            className={[
                'sue-checkout-field',

                'sue-checkout-information-field',

                fullWidth
                    ? 'sue-checkout-field--full'
                    : '',
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <label htmlFor={id}>
                {label}

                {required ? (
                    <span
                        className="sue-checkout-information-required"
                        aria-hidden="true"
                    >
                        {' '}*
                    </span>
                ) : (
                    <span className="sue-checkout-information-optional">
                        {' '}(optional)
                    </span>
                )}
            </label>

            <div className="sue-checkout-information-select-wrap">
                <select
                    id={id}
                    name={name}
                    value={value || ''}
                    required={required}
                    disabled={disabled}
                    autoComplete={autoComplete}
                    aria-invalid={
                        error ? true : undefined
                    }
                    aria-describedby={
                        error
                            ? errorId
                            : undefined
                    }
                    onChange={(event) =>
                        onChange(event.target.value)
                    }
                >
                    <option
                        value=""
                        disabled={required}
                    >
                        {placeholder}
                    </option>

                    {options.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>

                <ChevronDown
                    size={17}
                    aria-hidden="true"
                />
            </div>

            {error && (
                <span
                    id={errorId}
                    className="sue-checkout-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   CUSTOMER INFORMATION FIELDS
   ========================================================= */

function CustomerFields({
    customer,
    onChange,
    errors,
    settings,
    disabled,
    authenticatedEmail,
}) {
    return (
        <div className="sue-checkout-form-grid">
            <InformationField
                name="customer.firstName"
                label="First name"
                value={customer.firstName}
                required
                disabled={disabled}
                autoComplete="given-name"
                placeholder="First name"
                maxLength={100}
                error={errors['customer.firstName']}
                onChange={(value) =>
                    onChange('firstName', value)
                }
            />

            <InformationField
                name="customer.lastName"
                label="Last name"
                value={customer.lastName}
                required
                disabled={disabled}
                autoComplete="family-name"
                placeholder="Last name"
                maxLength={100}
                error={errors['customer.lastName']}
                onChange={(value) =>
                    onChange('lastName', value)
                }
            />

            <InformationField
                name="customer.email"
                label="Email address"
                type="email"
                value={customer.email}
                required
                fullWidth
                disabled={disabled}
                readOnly={Boolean(authenticatedEmail)}
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                maxLength={254}
                icon={Mail}
                hint={
                    authenticatedEmail
                        ? 'Email address associated with your account.'
                        : 'Used for order confirmation and updates.'
                }
                error={errors['customer.email']}
                onChange={(value) =>
                    onChange('email', value)
                }
            />

            <InformationField
                name="customer.phone"
                label="Phone number"
                type="tel"
                value={customer.phone}
                required={settings.requirePhone}
                fullWidth
                disabled={disabled}
                autoComplete="tel"
                inputMode="tel"
                placeholder="+254 7XX XXX XXX"
                maxLength={30}
                icon={Phone}
                hint="Used to communicate delivery arrangements."
                error={errors['customer.phone']}
                onChange={(value) =>
                    onChange('phone', value)
                }
            />
        </div>
    )
}

/* =========================================================
   REUSABLE ADDRESS FIELDS
   ========================================================= */

function AddressFields({
    address,
    prefix,
    countries,
    counties,
    settings,
    errors,
    disabled,
    onChange,
}) {
    const isKenya =
        address.country === 'KE'

    const autocompleteSection =
        prefix === 'billingAddress'
            ? 'section-billing billing'
            : 'section-delivery shipping'

    const countryOptions = countries.map(
        (country) => ({
            value: country.code,
            label: country.name,
        })
    )

    const getError = (field) =>
        errors[`${prefix}.${field}`]

    return (
        <div className="sue-checkout-form-grid">
            <InformationSelect
                name={`${prefix}.country`}
                label="Country"
                value={address.country}
                options={countryOptions}
                required
                fullWidth
                disabled={disabled}
                autoComplete={`${autocompleteSection} country`}
                placeholder="Select country"
                error={getError('country')}
                onChange={(value) =>
                    onChange('country', value)
                }
            />

            {isKenya ? (
                <InformationSelect
                    name={`${prefix}.county`}
                    label="County"
                    value={address.county}
                    options={counties}
                    required={settings.requireCounty}
                    disabled={disabled}
                    autoComplete={`${autocompleteSection} address-level1`}
                    placeholder="Select county"
                    error={getError('county')}
                    onChange={(value) =>
                        onChange('county', value)
                    }
                />
            ) : (
                <InformationField
                    name={`${prefix}.county`}
                    label="State / Region"
                    value={address.county}
                    required={settings.requireCounty}
                    disabled={disabled}
                    autoComplete={`${autocompleteSection} address-level1`}
                    placeholder="State or region"
                    maxLength={100}
                    error={getError('county')}
                    onChange={(value) =>
                        onChange('county', value)
                    }
                />
            )}

            <InformationField
                name={`${prefix}.city`}
                label="Town / City"
                value={address.city}
                required={settings.requireCity}
                disabled={disabled}
                autoComplete={`${autocompleteSection} address-level2`}
                placeholder="Town or city"
                maxLength={100}
                error={getError('city')}
                onChange={(value) =>
                    onChange('city', value)
                }
            />

            <InformationField
                name={`${prefix}.area`}
                label="Area / Estate"
                value={address.area}
                required={settings.requireArea}
                fullWidth
                disabled={disabled}
                autoComplete={`${autocompleteSection} address-level3`}
                placeholder="Neighbourhood, estate or area"
                maxLength={150}
                error={getError('area')}
                onChange={(value) =>
                    onChange('area', value)
                }
            />

            <InformationField
                name={`${prefix}.addressLine1`}
                label="Street / Building address"
                value={address.addressLine1}
                required={settings.requireAddressLine1}
                fullWidth
                disabled={disabled}
                autoComplete={`${autocompleteSection} address-line1`}
                placeholder="Street name or building"
                maxLength={250}
                error={getError('addressLine1')}
                onChange={(value) =>
                    onChange('addressLine1', value)
                }
            />

            {settings.showAddressLine2 && (
                <InformationField
                    name={`${prefix}.addressLine2`}
                    label="Apartment / House number"
                    value={address.addressLine2}
                    fullWidth
                    disabled={disabled}
                    autoComplete={`${autocompleteSection} address-line2`}
                    placeholder="Apartment, floor or house number"
                    maxLength={250}
                    error={getError('addressLine2')}
                    onChange={(value) =>
                        onChange('addressLine2', value)
                    }
                />
            )}

            {settings.showPostalCode && (
                <InformationField
                    name={`${prefix}.postalCode`}
                    label="Postal code"
                    value={address.postalCode}
                    required={settings.requirePostalCode}
                    fullWidth
                    disabled={disabled}
                    autoComplete={`${autocompleteSection} postal-code`}
                    inputMode={
                        isKenya
                            ? 'numeric'
                            : 'text'
                    }
                    placeholder="Postal code"
                    maxLength={
                        isKenya
                            ? 5
                            : 20
                    }
                    error={getError('postalCode')}
                    onChange={(value) =>
                        onChange('postalCode', value)
                    }
                />
            )}

            {settings.showLandmark && (
                <InformationField
                    name={`${prefix}.landmark`}
                    label="Nearest landmark"
                    value={address.landmark}
                    fullWidth
                    disabled={disabled}
                    placeholder="Nearby landmark"
                    maxLength={250}
                    error={getError('landmark')}
                    onChange={(value) =>
                        onChange('landmark', value)
                    }
                />
            )}
        </div>
    )
}

/* =========================================================
   AUTHENTICATED CUSTOMER PREFILL
   ========================================================= */

function CustomerPrefill({
    disabled,
    onPrefill,
}) {
    return (
        <div className="sue-checkout-information-prefill">
            <CheckCircle2
                size={21}
                aria-hidden="true"
            />

            <div>
                <strong>
                    Your account information
                </strong>

                <p>
                    Use the contact details saved
                    in your customer account.
                </p>
            </div>

            <button
                type="button"
                disabled={disabled}
                onClick={onPrefill}
            >
                Use my details
            </button>
        </div>
    )
}

/* =========================================================
   MAIN CHECKOUT INFORMATION COMPONENT
   ========================================================= */

export default function CheckoutInformation({
    checkout = {},

    auth,

    configuration,

    settings: providedSettings,

    countries: providedCountries,

    counties: providedCounties,

    disabled = false,

    busy = false,

    onChange,

    onComplete,
}) {
    const formRef = useRef(null)

    const notesId = useId()

    const [errors, setErrors] = useState({})

    const settings = useMemo(
        () => normalizeSettings(
            providedSettings,
            configuration
        ),
        [providedSettings, configuration]
    )

    const countries = useMemo(
        () => normalizeCountries(
            providedCountries,
            configuration
        ),
        [providedCountries, configuration]
    )

    const counties = useMemo(
        () => normalizeCounties(
            providedCounties ??
            configuration?.checkout?.counties ??
            KENYAN_COUNTIES
        ),
        [providedCounties, configuration]
    )

    const authenticatedCustomer =
        auth?.isAuthenticated === true
            ? auth.customer
            : null

    const authenticatedEmail =
        settings.lockAuthenticatedEmail &&
            authenticatedCustomer?.email
            ? trimmed(
                authenticatedCustomer.email
            ).toLowerCase()
            : ''

    const customer = {
        ...EMPTY_CUSTOMER,

        ...(checkout.customer || {}),

        ...(authenticatedEmail
            ? {
                email: authenticatedEmail,
            }
            : {}),
    }

    const deliveryAddress = {
        ...EMPTY_ADDRESS,

        ...(checkout.deliveryAddress || {}),
    }

    const billingAddress = {
        ...EMPTY_ADDRESS,

        ...(checkout.billingAddress || {}),
    }

    const billingSameAsDelivery =
        !settings.showBillingAddress ||
        checkout.billingSameAsDelivery !== false

    const notes = settings.showDeliveryInstructions
        ? text(checkout.notes)
        : ''

    const connected =
        typeof onChange === 'function' &&
        typeof onComplete === 'function'

    const isDisabled =
        disabled ||
        busy ||
        !connected

    const hasCountries =
        countries.length > 0

    const errorCount =
        Object.keys(errors).length

    /* =====================================================
       ERROR MANAGEMENT
       ===================================================== */

    function clearErrors(...fields) {
        setErrors((previous) => {
            const next = {
                ...previous,
            }

            fields.forEach((field) => {
                delete next[field]
            })

            return next
        })
    }

    /* =====================================================
       CUSTOMER UPDATE
       ===================================================== */

    function updateCustomer(field, value) {
        if (isDisabled) {
            return
        }

        if (
            field === 'email' &&
            authenticatedEmail
        ) {
            return
        }

        onChange((previous) => ({
            customer: {
                ...EMPTY_CUSTOMER,

                ...previous.customer,

                [field]: value,
            },

            quote: null,

            deliveryMethodId: '',

            pickupPointId: '',

            paymentMethod: '',
        }))

        clearErrors(`customer.${field}`)
    }

    /* =====================================================
       ADDRESS UPDATE
       ===================================================== */

    function updateAddress(prefix, field, value) {
        if (isDisabled) {
            return
        }

        onChange((previous) => {
            const currentAddress = {
                ...EMPTY_ADDRESS,

                ...previous[prefix],
            }

            const nextAddress =
                field === 'country'
                    ? {
                        ...EMPTY_ADDRESS,

                        country: value,
                    }
                    : {
                        ...currentAddress,

                        [field]: value,
                    }

            return {
                [prefix]: nextAddress,

                quote: null,

                deliveryMethodId: '',

                pickupPointId: '',

                paymentMethod: '',
            }
        })

        if (field === 'country') {
            setErrors((previous) =>
                Object.fromEntries(
                    Object.entries(previous)
                        .filter(([key]) =>
                            !key.startsWith(
                                `${prefix}.`
                            ) &&
                            key !== 'customer.phone'
                        )
                )
            )
        } else {
            clearErrors(`${prefix}.${field}`)
        }
    }

    /* =====================================================
       BILLING ADDRESS TOGGLE
       ===================================================== */

    function updateBillingPreference(value) {
        if (isDisabled) {
            return
        }

        onChange({
            billingSameAsDelivery: value,

            quote: null,

            paymentMethod: '',
        })

        setErrors((previous) =>
            Object.fromEntries(
                Object.entries(previous)
                    .filter(([key]) =>
                        !key.startsWith(
                            'billingAddress.'
                        )
                    )
            )
        )
    }

    /* =====================================================
       DELIVERY INSTRUCTIONS
       ===================================================== */

    function updateNotes(value) {
        if (isDisabled) {
            return
        }

        onChange({
            notes: value,

            quote: null,
        })

        clearErrors('notes')
    }

    /* =====================================================
       PREFILL CUSTOMER INFORMATION
       ===================================================== */

    function handlePrefill() {
        if (
            isDisabled ||
            !authenticatedCustomer
        ) {
            return
        }

        const profile = normalizeCustomer(
            authenticatedCustomer
        )

        onChange((previous) => ({
            customer: {
                ...EMPTY_CUSTOMER,

                ...previous.customer,

                ...Object.fromEntries(
                    Object.entries(profile)
                        .filter(([, value]) =>
                            Boolean(value)
                        )
                ),
            },

            quote: null,

            deliveryMethodId: '',

            pickupPointId: '',

            paymentMethod: '',
        }))

        setErrors((previous) =>
            Object.fromEntries(
                Object.entries(previous)
                    .filter(([key]) =>
                        !key.startsWith('customer.')
                    )
            )
        )
    }

    /* =====================================================
       FORM SUBMISSION
       ===================================================== */

    function handleSubmit(event) {
        event.preventDefault()

        if (
            isDisabled ||
            !hasCountries
        ) {
            return
        }

        const normalizedDelivery =
            normalizeAddress(deliveryAddress)

        const normalizedBilling =
            billingSameAsDelivery
                ? {
                    ...normalizedDelivery,
                }
                : normalizeAddress(billingAddress)

        const normalizedCustomer =
            normalizeCustomer(customer)

        normalizedCustomer.phone =
            normalizePhoneNumber(
                normalizedCustomer.phone,
                normalizedDelivery.country
            )

        const normalizedNotes =
            trimmed(notes)

        /*
         * Do not submit values from fields
         * disabled by the checkout configuration.
         */

        for (const address of [
            normalizedDelivery,
            normalizedBilling,
        ]) {
            if (!settings.showAddressLine2) {
                address.addressLine2 = ''
            }

            if (!settings.showPostalCode) {
                address.postalCode = ''
            }

            if (!settings.showLandmark) {
                address.landmark = ''
            }
        }

        const nextErrors = validateInformation({
            customer: normalizedCustomer,

            deliveryAddress: normalizedDelivery,

            billingAddress: normalizedBilling,

            billingSameAsDelivery,

            notes: normalizedNotes,

            settings,

            countries,

            counties,

            authenticatedEmail,
        })

        setErrors(nextErrors)

        if (Object.keys(nextErrors).length > 0) {
            const firstField =
                Object.keys(nextErrors)[0]

            const input =
                formRef.current?.elements.namedItem(
                    firstField
                )

            if (
                input &&
                typeof input.focus === 'function'
            ) {
                input.focus()
            }

            return
        }

        onComplete({
            customer: normalizedCustomer,

            deliveryAddress: normalizedDelivery,

            billingAddress: normalizedBilling,

            billingSameAsDelivery,

            notes: normalizedNotes,

            deliveryMethodId: '',

            pickupPointId: '',

            paymentMethod: '',

            quote: null,

            acceptedTerms: false,

            acceptedPrivacyPolicy: false,
        })
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <form
            ref={formRef}
            className="sue-checkout-form sue-checkout-information sue-v2-commerce sue-v2-information"
            onSubmit={handleSubmit}
            noValidate
        >
            {!connected && (
                <div
                    className="sue-checkout-information-alert"
                    role="alert"
                >
                    <CircleAlert
                        size={20}
                        aria-hidden="true"
                    />

                    <p>
                        Checkout information is not
                        connected to the checkout page.
                    </p>
                </div>
            )}

            {!hasCountries && (
                <div
                    className="sue-checkout-information-alert"
                    role="alert"
                >
                    <CircleAlert
                        size={20}
                        aria-hidden="true"
                    />

                    <p>
                        Delivery locations are currently
                        unavailable.
                    </p>
                </div>
            )}

            {errorCount > 0 && (
                <div
                    className="sue-checkout-information-alert"
                    role="alert"
                >
                    <CircleAlert
                        size={21}
                        aria-hidden="true"
                    />

                    <div>
                        <strong>
                            Please review your information
                        </strong>

                        <p>
                            {errorCount}{' '}
                            {errorCount === 1
                                ? 'field requires'
                                : 'fields require'}{' '}
                            your attention.
                        </p>
                    </div>
                </div>
            )}

            <div className="sue-v2-information-sections">
            {/* CUSTOMER INFORMATION */}

            <section className="sue-checkout-information-section">
                <SectionHeading
                    icon={UserRound}
                    title={settings.contactHeading}
                    description="Enter the contact details for your order."
                />

                {authenticatedCustomer &&
                    settings.showCustomerPrefill && (
                        <CustomerPrefill
                            disabled={isDisabled}
                            onPrefill={handlePrefill}
                        />
                    )}

                <CustomerFields
                    customer={customer}
                    settings={settings}
                    errors={errors}
                    disabled={isDisabled}
                    authenticatedEmail={authenticatedEmail}
                    onChange={updateCustomer}
                />
            </section>

            {/* DELIVERY ADDRESS */}

            <section className="sue-checkout-information-section">
                <SectionHeading
                    icon={MapPin}
                    title={settings.deliveryHeading}
                    description="Enter the address where you would like your order delivered."
                />

                <AddressFields
                    address={deliveryAddress}
                    prefix="deliveryAddress"
                    countries={countries}
                    counties={counties}
                    settings={settings}
                    errors={errors}
                    disabled={
                        isDisabled ||
                        !hasCountries
                    }
                    onChange={(field, value) =>
                        updateAddress(
                            'deliveryAddress',
                            field,
                            value
                        )
                    }
                />
            </section>

            {/* BILLING ADDRESS */}

            {settings.showBillingAddress && (
                <section className="sue-checkout-information-section">
                    <SectionHeading
                        icon={CreditCard}
                        title={settings.billingHeading}
                        description="Specify the billing address for your order."
                    />

                    <label className="sue-checkout-checkbox sue-checkout-information-billing-toggle">
                        <input
                            type="checkbox"
                            checked={billingSameAsDelivery}
                            disabled={isDisabled}
                            onChange={(event) =>
                                updateBillingPreference(
                                    event.target.checked
                                )
                            }
                        />

                        <span>
                            Billing address is the same
                            as delivery address
                        </span>
                    </label>

                    {!billingSameAsDelivery && (
                        <div className="sue-checkout-information-billing-fields">
                            <AddressFields
                                address={billingAddress}
                                prefix="billingAddress"
                                countries={countries}
                                counties={counties}
                                settings={settings}
                                errors={errors}
                                disabled={
                                    isDisabled ||
                                    !hasCountries
                                }
                                onChange={(field, value) =>
                                    updateAddress(
                                        'billingAddress',
                                        field,
                                        value
                                    )
                                }
                            />
                        </div>
                    )}
                </section>
            )}

            {/* DELIVERY INSTRUCTIONS */}

            {settings.showDeliveryInstructions && (
                <section className="sue-checkout-information-section">
                    <SectionHeading
                        icon={ClipboardList}
                        title={settings.instructionsHeading}
                        description="Provide any additional instructions for your delivery."
                    />

                    <div className="sue-checkout-field">
                        <label htmlFor={notesId}>
                            Additional instructions

                            <span className="sue-checkout-information-optional">
                                {' '}(optional)
                            </span>
                        </label>

                        <textarea
                            id={notesId}
                            name="notes"
                            value={notes}
                            disabled={isDisabled}
                            maxLength={settings.maxNotesLength}
                            placeholder="Additional instructions for the delivery team..."
                            aria-invalid={
                                errors.notes
                                    ? true
                                    : undefined
                            }
                            aria-describedby={`${notesId}-hint${errors.notes
                                ? ` ${notesId}-error`
                                : ''
                                }`}
                            onChange={(event) =>
                                updateNotes(
                                    event.target.value
                                )
                            }
                        />

                        <div
                            id={`${notesId}-hint`}
                            className="sue-checkout-information-notes-meta"
                        >
                            <span>
                                Do not include passwords,
                                payment PINs or sensitive
                                personal information.
                            </span>

                            <span>
                                {notes.length}/
                                {settings.maxNotesLength}
                            </span>
                        </div>

                        {errors.notes && (
                            <span
                                id={`${notesId}-error`}
                                className="sue-checkout-field-error"
                            >
                                {errors.notes}
                            </span>
                        )}
                    </div>
                </section>
            )}

            {/* PRIVACY NOTICE */}

            </div>

            {settings.showPrivacyNotice && (
                <div className="sue-checkout-information-privacy">
                    <ShieldCheck
                        size={22}
                        aria-hidden="true"
                    />

                    <p>
                        {settings.privacyNotice}
                    </p>
                </div>
            )}

            {/* DISABLED CHECKOUT NOTICE */}

            {disabled && (
                <div className="sue-checkout-information-disabled">
                    <Info
                        size={18}
                        aria-hidden="true"
                    />

                    <p>
                        Customer information cannot be
                        submitted while checkout is
                        unavailable.
                    </p>
                </div>
            )}

            {/* CONTINUE BUTTON */}

            <div className="sue-checkout-information-actions">
                <button
                    type="submit"
                    className="sue-checkout-button sue-checkout-button--primary"
                    disabled={
                        isDisabled ||
                        !hasCountries
                    }
                >
                    {settings.continueLabel}

                    <ArrowRight
                        size={18}
                        aria-hidden="true"
                    />
                </button>
            </div>
        </form>
    )
}