import CinematicWellness from '../../components/programs/CinematicWellness.jsx'

import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    Clock3,
    Leaf,
    LoaderCircle,
    Mail,
    MapPin,
    Monitor,
    RefreshCw,
    UserRound,
} from 'lucide-react'

import {
    getProgramBySlug,
    getProgramAvailability,
    registerForProgram,
} from '../../services/programs.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './ProgramRegistrationPage.css'
import '../../components/programs/EditorialPrograms.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_CONTENT = {
    heading: 'Register for a Program',
    description:
        'Complete your registration details to take the next step in your learning and wellbeing journey.',

    participantHeading: 'Participant Information',
    consentHeading: 'Terms and Consent',
    summaryHeading: 'Registration Summary',
    submitLabel: 'Submit Registration',

    successHeading: 'Registration Submitted',
    successDescription:
        'Your registration request has been received.',

    showBreadcrumbs: true,
    showPhone: true,
    requirePhone: false,
    showProgramImage: true,
    showRequirements: true,
}

const INITIAL_FORM = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    acceptedTerms: false,
    acceptedPrivacyPolicy: false,
}

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return value === null || value === undefined
        ? ''
        : String(value).trim()
}

function normalizeBoolean(value) {
    return [true, 1, '1', 'true'].includes(value)
}

function isEnabled(value) {
    return ![false, 0, '0', 'false'].includes(value)
}

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : null
}

function normalizePrice(value) {
    const number = normalizeNumber(value)

    return number !== null && number >= 0
        ? number
        : null
}

function getDisplayName(value) {
    if (value && typeof value === 'object') {
        return normalizeText(
            value.name ??
            value.title ??
            value.label
        )
    }

    return normalizeText(value)
}

function normalizeImage(value) {
    const image = normalizeText(
        typeof value === 'object'
            ? value?.url ?? value?.src
            : value
    )

    if (
        image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        return url.protocol === 'https:'
            ? url.href
            : ''
    } catch {
        return ''
    }
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date
}

function formatDate(value) {
    const date = normalizeDate(value)

    if (!date) {
        return ''
    }

    return new Intl.DateTimeFormat('en-KE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function formatCurrency(value, currency = 'KES') {
    if (value === null) {
        return 'To be confirmed'
    }

    if (value === 0) {
        return 'Free'
    }

    if (currency === 'KES') {
        return `KSh ${value.toLocaleString('en-KE', {
            maximumFractionDigits: 2,
        })}`
    }

    try {
        return new Intl.NumberFormat('en-KE', {
            style: 'currency',
            currency,
        }).format(value)
    } catch {
        return `${currency} ${value}`
    }
}

function normalizeList(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return value
        .map((item) =>
            normalizeText(
                typeof item === 'object'
                    ? item?.text ??
                    item?.description ??
                    item?.title
                    : item
            )
        )
        .filter(Boolean)
}

function normalizeDeliveryFormat(value) {
    const format = normalizeText(
        typeof value === 'object'
            ? value?.value ?? value?.slug ?? value?.name
            : value
    )
        .toLowerCase()
        .replace(/[\s-]+/g, '_')

    const labels = {
        online: 'Online',
        in_person: 'In Person',
        hybrid: 'Hybrid',
    }

    return {
        value: format,
        label: labels[format] || getDisplayName(value),
    }
}

/* =========================================================
   PROGRAM NORMALIZATION
   ========================================================= */

function normalizeProgram(raw) {
    if (!raw || typeof raw !== 'object') {
        return null
    }

    const title = normalizeText(
        raw.title ?? raw.name
    )

    const slug = normalizeText(raw.slug)

    if (!title || !slug) {
        return null
    }

    return {
        id:
            raw.id ??
            raw.publicId ??
            raw.public_id ??
            slug,

        slug,
        title,

        category: getDisplayName(raw.category),

        description: normalizeText(
            raw.shortDescription ??
            raw.short_description ??
            raw.summary
        ),

        image: normalizeImage(
            raw.coverImage ??
            raw.cover_image ??
            raw.image ??
            raw.imageUrl
        ),

        duration: normalizeText(raw.duration),

        deliveryFormat: normalizeDeliveryFormat(
            raw.deliveryFormat ??
            raw.delivery_format ??
            raw.format
        ),

        location: getDisplayName(raw.location),

        price: normalizePrice(raw.price),

        originalPrice: normalizePrice(
            raw.originalPrice ??
            raw.original_price
        ),

        currency:
            normalizeText(raw.currency).toUpperCase() ||
            'KES',

        startDate:
            raw.startDate ??
            raw.start_date ??
            null,

        endDate:
            raw.endDate ??
            raw.end_date ??
            null,

        registrationDeadline:
            raw.registrationDeadline ??
            raw.registration_deadline ??
            null,

        registrationOpen: normalizeBoolean(
            raw.registrationOpen ??
            raw.registration_open
        ),

        remainingSlots: normalizeNumber(
            raw.remainingSlots ??
            raw.remaining_slots ??
            raw.availableSlots
        ),

        status: normalizeText(raw.status).toLowerCase(),

        requirements: normalizeList(
            raw.requirements ??
            raw.prerequisites
        ),
    }
}

/* =========================================================
   AVAILABILITY NORMALIZATION
   ========================================================= */

function resolveAvailability(program, raw) {
    const availability = raw ?? {}

    const remainingSlots = normalizeNumber(
        availability.remainingSlots ??
        availability.remaining_slots ??
        availability.availableSlots ??
        program.remainingSlots
    )

    const deadline = normalizeDate(
        availability.registrationDeadline ??
        availability.registration_deadline ??
        program.registrationDeadline
    )

    const registrationOpen = normalizeBoolean(
        availability.canRegister ??
        availability.registrationOpen ??
        availability.registration_open ??
        availability.isOpen ??
        program.registrationOpen
    )

    const status = normalizeText(
        availability.status ??
        program.status
    ).toLowerCase()

    const deadlinePassed =
        deadline !== null &&
        deadline.getTime() <= Date.now()

    const soldOut =
        remainingSlots !== null &&
        remainingSlots <= 0

    const unavailableStatus = [
        'draft',
        'archived',
        'inactive',
        'cancelled',
        'completed',
        'closed',
        'sold_out',
        'coming_soon',
    ].includes(status)

    const price = normalizePrice(
        availability.price ??
        availability.registrationFee ??
        program.price
    )

    const currency =
        normalizeText(
            availability.currency ??
            program.currency
        ).toUpperCase() || 'KES'

    const canRegister =
        Boolean(raw) &&
        registrationOpen &&
        !deadlinePassed &&
        !soldOut &&
        !unavailableStatus &&
        price !== null

    let message = 'Registration is currently closed.'

    if (status === 'cancelled') {
        message = 'This program has been cancelled.'
    } else if (status === 'completed') {
        message = 'This program has already ended.'
    } else if (soldOut) {
        message = 'This program is fully booked.'
    } else if (deadlinePassed) {
        message = 'The registration deadline has passed.'
    } else if (price === null) {
        message = 'The registration fee has not been confirmed.'
    } else if (canRegister) {
        message = 'Registration is open.'
    }

    return {
        canRegister,
        remainingSlots,
        deadline,
        price,
        currency,
        message,
    }
}

/* =========================================================
   FORM VALIDATION
   ========================================================= */

function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function isValidPhone(value) {
    const normalized = value.replace(/[\s()-]/g, '')

    return /^\+?\d{7,15}$/.test(normalized)
}

function validateForm(form, settings) {
    const errors = {}

    const firstName = normalizeText(form.firstName)
    const lastName = normalizeText(form.lastName)
    const email = normalizeText(form.email)
    const phone = normalizeText(form.phone)

    if (!firstName) {
        errors.firstName = 'Enter your first name.'
    } else if (firstName.length > 80) {
        errors.firstName = 'Use no more than 80 characters.'
    }

    if (!lastName) {
        errors.lastName = 'Enter your last name.'
    } else if (lastName.length > 80) {
        errors.lastName = 'Use no more than 80 characters.'
    }

    if (!email) {
        errors.email = 'Enter your email address.'
    } else if (
        email.length > 254 ||
        !isValidEmail(email)
    ) {
        errors.email = 'Enter a valid email address.'
    }

    const showPhone =
        isEnabled(settings.showPhone) ||
        normalizeBoolean(settings.requirePhone)

    if (showPhone) {
        if (
            normalizeBoolean(settings.requirePhone) &&
            !phone
        ) {
            errors.phone = 'Enter your phone number.'
        } else if (phone && !isValidPhone(phone)) {
            errors.phone = 'Enter a valid phone number.'
        }
    }

    if (!form.acceptedTerms) {
        errors.acceptedTerms =
            'You must accept the terms and conditions.'
    }

    if (!form.acceptedPrivacyPolicy) {
        errors.acceptedPrivacyPolicy =
            'You must acknowledge the privacy policy.'
    }

    return errors
}

function createRegistrationPayload(form, settings) {
    const includePhone =
        isEnabled(settings.showPhone) ||
        normalizeBoolean(settings.requirePhone)

    return {
        firstName: normalizeText(form.firstName),
        lastName: normalizeText(form.lastName),
        email: normalizeText(form.email).toLowerCase(),

        ...(includePhone && normalizeText(form.phone)
            ? {
                phone: normalizeText(form.phone),
            }
            : {}),

        acceptedTerms: form.acceptedTerms === true,

        acceptedPrivacyPolicy:
            form.acceptedPrivacyPolicy === true,
    }
}

/* =========================================================
   IDEMPOTENCY
   ========================================================= */

function createIdempotencyKey() {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID()
    }

    if (typeof globalThis.crypto?.getRandomValues === 'function') {
        const bytes = new Uint8Array(16)

        globalThis.crypto.getRandomValues(bytes)

        return Array.from(bytes)
            .map((byte) => byte.toString(16).padStart(2, '0'))
            .join('')
    }

    throw new Error(
        'Secure registration identifiers are unavailable.'
    )
}

/* =========================================================
   REGISTRATION RESPONSE
   ========================================================= */

function normalizeRegistration(response) {
    const raw = response?.registration ?? response

    if (!raw || typeof raw !== 'object') {
        throw new Error(
            'The registration response could not be confirmed.'
        )
    }

    const id =
        raw.id ??
        raw.registrationId ??
        raw.registration_id ??
        raw.publicId ??
        null

    const reference = normalizeText(
        raw.reference ??
        raw.registrationNumber ??
        raw.registration_number ??
        raw.registrationReference ??
        id
    )

    const status = normalizeText(
        raw.status
    ).toLowerCase()

    const paymentStatus = normalizeText(
        raw.paymentStatus ??
        raw.payment_status ??
        raw.payment?.status
    ).toLowerCase()

    if (
        raw.success === false ||
        ['failed', 'rejected', 'cancelled'].includes(status)
    ) {
        throw new Error(
            'The registration was not accepted.'
        )
    }

    if (!id && !reference) {
        throw new Error(
            'No registration reference was received. Contact SUE before submitting another request.'
        )
    }

    return {
        id,
        reference,
        status,
        paymentStatus,

        paymentRequired: normalizeBoolean(
            raw.paymentRequired ??
            raw.payment_required ??
            raw.payment?.required
        ),

        amount: normalizePrice(
            raw.amount ??
            raw.totalAmount ??
            raw.payment?.amount
        ),

        currency:
            normalizeText(
                raw.currency ??
                raw.payment?.currency
            ).toUpperCase() || 'KES',
    }
}

function getSubmissionError(error) {
    const code = normalizeText(error?.code).toUpperCase()

    const messages = {
        PROGRAM_NOT_FOUND:
            'This program is no longer available.',

        REGISTRATION_CLOSED:
            'Registration for this program has closed.',

        PROGRAM_FULL:
            'This program is fully booked.',

        PROGRAM_SOLD_OUT:
            'This program is fully booked.',

        ALREADY_REGISTERED:
            'A registration already exists for these details.',

        DUPLICATE_REGISTRATION:
            'A registration already exists for these details.',

        MOCK_REGISTRATION_DISABLED:
            'Registration is unavailable in demonstration mode. No registration has been created.',

        PAYMENT_REQUIRED:
            'Additional payment arrangements are required. Please contact SUE.',
    }

    if (messages[code]) {
        return messages[code]
    }

    if (Number(error?.status) === 429) {
        return 'Too many requests. Please wait before trying again.'
    }

    return normalizeText(error?.message) ||
        'We could not confirm your registration. Please try again.'
}

/* =========================================================
   PROGRAM REGISTRATION DATA HOOK
   ========================================================= */

function useRegistrationData(slug) {
    const [version, setVersion] = useState(0)

    const [state, setState] = useState({
        requestKey: null,
        program: null,
        availability: null,
        error: null,
        isLoading: true,
    })

    const requestKey = `${slug}:${version}`

    useEffect(() => {
        const controller = new AbortController()

        async function loadData() {
            try {
                const programResponse = await getProgramBySlug(
                    slug,
                    {
                        signal: controller.signal,
                    }
                )

                const program = normalizeProgram(programResponse)

                if (!program) {
                    throw new Error(
                        'Invalid program information received.'
                    )
                }

                const availability = await getProgramAvailability(
                    program.slug,
                    {
                        signal: controller.signal,
                    }
                )

                if (controller.signal.aborted) {
                    return
                }

                setState({
                    requestKey,
                    program,
                    availability,
                    error: null,
                    isLoading: false,
                })
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    requestKey,
                    program: null,
                    availability: null,
                    error,
                    isLoading: false,
                })
            }
        }

        loadData()

        return () => {
            controller.abort()
        }
    }, [slug, requestKey])

    const isCurrent =
        state.requestKey === requestKey

    return {
        program: isCurrent ? state.program : null,

        availability:
            isCurrent ? state.availability : null,

        error: isCurrent ? state.error : null,

        isLoading:
            !isCurrent || state.isLoading,

        retry() {
            setVersion((previous) => previous + 1)
        },
    }
}

/* =========================================================
   PAGE TITLE
   ========================================================= */

function useRegistrationTitle(program) {
    useEffect(() => {
        const previousTitle = document.title

        document.title = program
            ? `Register for ${program.title} | SUE`
            : 'Program Registration | SUE'

        return () => {
            document.title = previousTitle
        }
    }, [program])
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function RegistrationBreadcrumbs({ program }) {
    return (
        <nav
            className="sue-program-registration-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight size={14} aria-hidden="true" />

            <Link to="/programs">Programs</Link>

            <ChevronRight size={14} aria-hidden="true" />

            <Link
                to={`/programs/${encodeURIComponent(program.slug)}`}
            >
                {program.title}
            </Link>

            <ChevronRight size={14} aria-hidden="true" />

            <span aria-current="page">
                Registration
            </span>
        </nav>
    )
}

/* =========================================================
   FORM FIELD
   ========================================================= */

function FormField({
    name,
    label,
    type = 'text',
    value,
    error,
    required = false,
    disabled = false,
    autoComplete,
    placeholder,
    maxLength,
    onChange,
}) {
    const inputId = `program-registration-${name}`

    const errorId = `${inputId}-error`

    return (
        <div
            className={[
                'sue-program-registration-field',
                error ? 'has-error' : '',
            ].filter(Boolean).join(' ')}
        >
            <label htmlFor={inputId}>
                {label}

                {required ? (
                    <span
                        className="sue-program-registration-required"
                        aria-hidden="true"
                    >
                        *
                    </span>
                ) : (
                    <small>Optional</small>
                )}
            </label>

            <input
                id={inputId}
                name={name}
                type={type}
                value={value}
                required={required}
                disabled={disabled}
                autoComplete={autoComplete}
                placeholder={placeholder}
                maxLength={maxLength}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) =>
                    onChange(name, event.target.value)
                }
            />

            {error && (
                <span
                    id={errorId}
                    className="sue-program-registration-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   PARTICIPANT INFORMATION
   ========================================================= */

function ParticipantInformation({
    form,
    errors,
    settings,
    disabled,
    onChange,
}) {
    const showPhone =
        isEnabled(settings.showPhone) ||
        normalizeBoolean(settings.requirePhone)

    return (
        <section id="registration-participant" className="sue-program-registration-panel sue-v2-registration-chapter">
            <div className="sue-program-registration-panel-heading">
                <div className="sue-program-registration-panel-icon">
                    <UserRound size={22} aria-hidden="true" />
                </div>

                <div>
                    <h2>{settings.participantHeading}</h2>

                    <p>
                        Enter the details of the person
                        participating in the program.
                    </p>
                </div>
            </div>

            <div className="sue-program-registration-fields">
                <div className="sue-program-registration-field-row">
                    <FormField
                        name="firstName"
                        label="First Name"
                        value={form.firstName}
                        error={errors.firstName}
                        autoComplete="given-name"
                        maxLength={80}
                        required
                        disabled={disabled}
                        onChange={onChange}
                    />

                    <FormField
                        name="lastName"
                        label="Last Name"
                        value={form.lastName}
                        error={errors.lastName}
                        autoComplete="family-name"
                        maxLength={80}
                        required
                        disabled={disabled}
                        onChange={onChange}
                    />
                </div>

                <FormField
                    name="email"
                    label="Email Address"
                    type="email"
                    value={form.email}
                    error={errors.email}
                    autoComplete="email"
                    maxLength={254}
                    required
                    disabled={disabled}
                    onChange={onChange}
                />

                {showPhone && (
                    <FormField
                        name="phone"
                        label="Phone Number"
                        type="tel"
                        value={form.phone}
                        error={errors.phone}
                        autoComplete="tel"
                        placeholder="+254"
                        maxLength={30}
                        required={
                            normalizeBoolean(settings.requirePhone)
                        }
                        disabled={disabled}
                        onChange={onChange}
                    />
                )}
            </div>

            <div className="sue-program-registration-information">
                <Mail size={18} aria-hidden="true" />

                <p>
                    Your contact information will be used
                    to communicate about this registration
                    in accordance with the privacy policy.
                </p>
            </div>
        </section>
    )
}

/* =========================================================
   PARTICIPATION REQUIREMENTS
   ========================================================= */

function ParticipationRequirements({ requirements }) {
    if (!requirements.length) {
        return null
    }

    return (
        <section id="registration-requirements" className="sue-program-registration-panel sue-v2-registration-chapter">
            <h2>Participation Requirements</h2>

            <p className="sue-program-registration-panel-description">
                Please review the following requirements
                before submitting your registration.
            </p>

            <ul className="sue-program-registration-requirements">
                {requirements.map((requirement, index) => (
                    <li key={index}>
                        <CheckCircle2
                            size={19}
                            aria-hidden="true"
                        />

                        <span>{requirement}</span>
                    </li>
                ))}
            </ul>
        </section>
    )
}

/* =========================================================
   CONSENT CHECKBOX
   ========================================================= */

function ConsentCheckbox({
    name,
    checked,
    error,
    disabled,
    onChange,
    children,
}) {
    const inputId = `program-registration-${name}`

    const errorId = `${inputId}-error`

    return (
        <div className="sue-program-registration-consent-item">
            <div className="sue-program-registration-checkbox-row">
                <input
                    id={inputId}
                    name={name}
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) =>
                        onChange(name, event.target.checked)
                    }
                />

                <label htmlFor={inputId}>
                    {children}
                </label>
            </div>

            {error && (
                <span
                    id={errorId}
                    className="sue-program-registration-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   CONSENT SECTION
   ========================================================= */

function RegistrationConsent({
    form,
    errors,
    settings,
    disabled,
    onChange,
}) {
    return (
        <section id="registration-consent" className="sue-program-registration-panel sue-v2-registration-chapter">
            <h2>{settings.consentHeading}</h2>

            <p className="sue-program-registration-panel-description">
                Review the applicable policies before
                completing your registration.
            </p>

            <div className="sue-program-registration-consents">
                <ConsentCheckbox
                    name="acceptedTerms"
                    checked={form.acceptedTerms}
                    error={errors.acceptedTerms}
                    disabled={disabled}
                    onChange={onChange}
                >
                    I have read and agree to the{' '}

                    <Link
                        to="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Terms and Conditions
                    </Link>
                    .
                </ConsentCheckbox>

                <ConsentCheckbox
                    name="acceptedPrivacyPolicy"
                    checked={form.acceptedPrivacyPolicy}
                    error={errors.acceptedPrivacyPolicy}
                    disabled={disabled}
                    onChange={onChange}
                >
                    I have read and acknowledge the{' '}

                    <Link
                        to="/privacy-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Privacy Policy
                    </Link>
                    .
                </ConsentCheckbox>
            </div>

            <div className="sue-program-registration-wellness-notice">
                <CircleAlert size={20} aria-hidden="true" />

                <div>
                    <strong>Important Information</strong>

                    <p>
                        SUE wellness programs are intended
                        for education and personal development.
                        They do not replace professional
                        medical or mental health care.
                        Where age restrictions or guardian
                        consent apply, these must be verified
                        before participation.
                    </p>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   PROGRAM IMAGE
   ========================================================= */

function RegistrationProgramImage({ program }) {
    const [failed, setFailed] = useState(false)

    return (
        <div className="sue-program-registration-image">
            {program.image && !failed ? (
                <img
                    src={program.image}
                    alt={program.title}
                    width={640}
                    height={400}
                    onError={() => setFailed(true)}
                />
            ) : (
                <div
                    className="sue-program-registration-image-fallback"
                    aria-hidden="true"
                >
                    <Leaf size={54} strokeWidth={1} />
                </div>
            )}
        </div>
    )
}

/* =========================================================
   REGISTRATION SUMMARY
   ========================================================= */

function RegistrationSummary({
    program,
    availability,
    settings,
    isSubmitting,
}) {
    const hasDiscount =
        availability.price !== null &&
        program.originalPrice !== null &&
        program.originalPrice > availability.price

    return (
        <aside
            id="registration-summary"
            className="sue-program-registration-summary sue-v2-registration-summary"
            aria-label="Registration summary"
        >
            <h2>{settings.summaryHeading}</h2>

            {isEnabled(settings.showProgramImage) && (
                <RegistrationProgramImage
                    key={program.image}
                    program={program}
                />
            )}

            <div className="sue-program-registration-summary-program">
                {program.category && (
                    <span className="sue-program-registration-category">
                        {program.category}
                    </span>
                )}

                <h3>{program.title}</h3>

                <Link
                    to={`/programs/${encodeURIComponent(program.slug)}`}
                >
                    View Program Details

                    <ArrowRight size={15} aria-hidden="true" />
                </Link>
            </div>

            <div className="sue-program-registration-summary-facts">
                {program.duration && (
                    <div>
                        <Clock3 size={18} aria-hidden="true" />

                        <span>{program.duration}</span>
                    </div>
                )}

                {program.deliveryFormat.label && (
                    <div>
                        <Monitor size={18} aria-hidden="true" />

                        <span>{program.deliveryFormat.label}</span>
                    </div>
                )}

                {formatDate(program.startDate) && (
                    <div>
                        <CalendarDays size={18} aria-hidden="true" />

                        <span>
                            Starts {formatDate(program.startDate)}
                        </span>
                    </div>
                )}

                {program.location && (
                    <div>
                        <MapPin size={18} aria-hidden="true" />

                        <span>{program.location}</span>
                    </div>
                )}

                <div>
                    <UserRound size={18} aria-hidden="true" />

                    <span>1 Participant</span>
                </div>
            </div>

            <div
                className={[
                    'sue-program-registration-availability',
                    availability.canRegister
                        ? 'is-open'
                        : 'is-closed',
                ].join(' ')}
            >
                {availability.canRegister ? (
                    <CheckCircle2 size={18} aria-hidden="true" />
                ) : (
                    <CircleAlert size={18} aria-hidden="true" />
                )}

                <span>{availability.message}</span>
            </div>

            <div className="sue-program-registration-costs">
                <div className="sue-program-registration-cost-row">
                    <span>Program Fee</span>

                    <strong>
                        {formatCurrency(
                            availability.price,
                            availability.currency
                        )}
                    </strong>
                </div>

                {hasDiscount && (
                    <div className="sue-program-registration-cost-row">
                        <span>Original Price</span>

                        <del>
                            {formatCurrency(
                                program.originalPrice,
                                availability.currency
                            )}
                        </del>
                    </div>
                )}

                <div className="sue-program-registration-total">
                    <span>Registration Fee</span>

                    <strong>
                        {formatCurrency(
                            availability.price,
                            availability.currency
                        )}
                    </strong>
                </div>
            </div>

            <button
                type="submit"
                form="sue-program-registration-form"
                className="sue-program-registration-primary-button"
                disabled={
                    !availability.canRegister ||
                    isSubmitting
                }
            >
                {isSubmitting ? (
                    <>
                        <LoaderCircle
                            size={19}
                            className="sue-program-registration-spinner"
                            aria-hidden="true"
                        />

                        Submitting Registration...
                    </>
                ) : (
                    <>
                        {settings.submitLabel}

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </>
                )}
            </button>

            <p className="sue-program-registration-summary-note">
                Submitting this form does not automatically
                charge you. Any required payment must be
                completed through a confirmed payment process.
            </p>

            <Link
                to={`/contact?subject=${encodeURIComponent(
                    `Registration enquiry: ${program.title}`
                )}`}
                className="sue-program-registration-help-link"
            >
                Need help with registration?
            </Link>
        </aside>
    )
}

/* =========================================================
   REGISTRATION SUCCESS
   ========================================================= */

function RegistrationSuccess({
    program,
    registration,
    settings,
}) {
    const confirmed = [
        'confirmed',
        'registered',
        'completed',
    ].includes(registration.status)

    const paid = [
        'paid',
        'completed',
        'succeeded',
        'not_required',
    ].includes(registration.paymentStatus)

    const paymentPending =
        !paid &&
        (
            registration.paymentRequired ||
            registration.status === 'pending_payment' ||
            [
                'pending',
                'unpaid',
                'required',
                'failed',
            ].includes(registration.paymentStatus)
        )

    const heading = paymentPending
        ? 'Registration Received'
        : confirmed
            ? 'Registration Confirmed'
            : settings.successHeading

    return (
        <section
            className="sue-program-registration-success"
            role="status"
        >
            <div className="sue-program-registration-success-icon">
                <CheckCircle2 size={48} strokeWidth={1.5} />
            </div>

            <span className="sue-program-registration-category">
                REGISTRATION UPDATE
            </span>

            <h1>{heading}</h1>

            <p>
                {paymentPending
                    ? 'Your registration has been received, but payment is still required before completion.'
                    : confirmed
                        ? 'Your registration has been confirmed.'
                        : settings.successDescription}
            </p>

            <div className="sue-program-registration-receipt">
                <div>
                    <span>Program</span>

                    <strong>{program.title}</strong>
                </div>

                <div>
                    <span>Registration Reference</span>

                    <strong>{registration.reference}</strong>
                </div>

                {registration.status && (
                    <div>
                        <span>Registration Status</span>

                        <strong className="sue-program-registration-status-text">
                            {registration.status.replace(/_/g, ' ')}
                        </strong>
                    </div>
                )}

                {registration.amount !== null && (
                    <div>
                        <span>Registration Amount</span>

                        <strong>
                            {formatCurrency(
                                registration.amount,
                                registration.currency
                            )}
                        </strong>
                    </div>
                )}

                {registration.paymentStatus && (
                    <div>
                        <span>Payment Status</span>

                        <strong className="sue-program-registration-status-text">
                            {registration.paymentStatus.replace(/_/g, ' ')}
                        </strong>
                    </div>
                )}
            </div>

            {paymentPending && (
                <div className="sue-program-registration-warning">
                    <CircleAlert size={21} aria-hidden="true" />

                    <p>
                        Your place is not confirmed by this
                        message alone. Contact SUE for the
                        approved payment and confirmation process.
                    </p>
                </div>
            )}

            <div className="sue-program-registration-success-actions">
                {paymentPending && (
                    <Link
                        to={`/contact?subject=${encodeURIComponent(
                            `Program registration: ${registration.reference}`
                        )}`}
                        className="sue-program-registration-primary-button"
                    >
                        Contact SUE

                        <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                )}

                <Link
                    to="/programs"
                    className="sue-program-registration-secondary-button"
                >
                    Explore Programs

                    <ArrowRight size={18} aria-hidden="true" />
                </Link>
            </div>
        </section>
    )
}

/* =========================================================
   CLOSED REGISTRATION
   ========================================================= */

function RegistrationUnavailable({
    program,
    availability,
    onRetry,
}) {
    return (
        <section className="sue-program-registration-state">
            <div className="sue-program-registration-state-icon">
                <CalendarDays size={42} strokeWidth={1.4} />
            </div>

            <h1>Registration Unavailable</h1>

            <h2>{program.title}</h2>

            <p>{availability.message}</p>

            <div className="sue-program-registration-state-actions">
                <button
                    type="button"
                    className="sue-program-registration-primary-button"
                    onClick={onRetry}
                >
                    <RefreshCw size={18} aria-hidden="true" />

                    Check Availability
                </button>

                <Link
                    to={`/programs/${encodeURIComponent(program.slug)}`}
                    className="sue-program-registration-secondary-button"
                >
                    <ArrowLeft size={18} aria-hidden="true" />

                    Back to Program
                </Link>
            </div>

            <Link
                className="sue-program-registration-help-link"
                to={`/contact?subject=${encodeURIComponent(
                    `Program availability: ${program.title}`
                )}`}
            >
                Contact us for more information
            </Link>
        </section>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function RegistrationLoading() {
    return (
        <div
            className="sue-program-registration-loading"
            role="status"
            aria-busy="true"
            aria-label="Loading registration"
        >
            <div className="sue-program-registration-loading-main">
                <div className="sue-program-registration-skeleton is-title" />

                <div className="sue-program-registration-skeleton is-text" />

                <div className="sue-program-registration-skeleton is-panel" />

                <div className="sue-program-registration-skeleton is-panel" />
            </div>

            <div className="sue-program-registration-loading-summary">
                <div className="sue-program-registration-skeleton is-title" />

                <div className="sue-program-registration-skeleton is-image" />

                <div className="sue-program-registration-skeleton is-text" />

                <div className="sue-program-registration-skeleton is-text" />

                <div className="sue-program-registration-skeleton is-button" />
            </div>
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function RegistrationError({ error, onRetry }) {
    const notFound =
        Number(error?.status) === 404 ||
        error?.code === 'PROGRAM_NOT_FOUND'

    return (
        <section
            className="sue-program-registration-state"
            role="alert"
        >
            <div className="sue-program-registration-state-icon">
                <CircleAlert size={42} strokeWidth={1.4} />
            </div>

            <h1>
                {notFound
                    ? 'Program Not Found'
                    : 'Unable to Load Registration'}
            </h1>

            <p>
                {notFound
                    ? 'The selected program may no longer be available.'
                    : 'We could not verify the program information and registration availability.'}
            </p>

            <div className="sue-program-registration-state-actions">
                {!notFound && (
                    <button
                        type="button"
                        className="sue-program-registration-primary-button"
                        onClick={onRetry}
                    >
                        <RefreshCw size={18} aria-hidden="true" />

                        Try Again
                    </button>
                )}

                <Link
                    to="/programs"
                    className="sue-program-registration-secondary-button"
                >
                    <ArrowLeft size={18} aria-hidden="true" />

                    Back to Programs
                </Link>
            </div>
        </section>
    )
}

/* =========================================================
   REGISTRATION FORM
   ========================================================= */

function ProgramRegistrationForm({
    program,
    initialAvailability,
    settings,
    customer,
    onAvailabilityRetry,
}) {
    const [form, setForm] = useState(() => ({
        ...INITIAL_FORM,

        firstName: normalizeText(
            customer?.firstName ??
            customer?.first_name
        ),

        lastName: normalizeText(
            customer?.lastName ??
            customer?.last_name
        ),

        email: normalizeText(customer?.email),

        phone: normalizeText(customer?.phone),
    }))

    const [errors, setErrors] = useState({})

    const [availability, setAvailability] = useState(
        () => resolveAvailability(
            program,
            initialAvailability
        )
    )

    const [isSubmitting, setIsSubmitting] = useState(false)

    const [submissionError, setSubmissionError] = useState('')

    const [registration, setRegistration] = useState(null)

    const [feeChanged, setFeeChanged] = useState(false)

    const formRef = useRef(null)

    const feedbackRef = useRef(null)

    const submitLockRef = useRef(false)

    const requestRef = useRef(null)

    const idempotencyRef = useRef(null)

    const mountedRef = useRef(true)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
            requestRef.current?.abort()
        }
    }, [])

    function focusFirstError(validationErrors) {
        const firstField = Object.keys(validationErrors)[0]

        if (!firstField) {
            return
        }

        requestAnimationFrame(() => {
            formRef.current
                ?.elements
                ?.namedItem(firstField)
                ?.focus()
        })
    }

    function handleChange(name, value) {
        if (submitLockRef.current) {
            return
        }

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }))

        setErrors((previous) => {
            if (!previous[name]) {
                return previous
            }

            const next = { ...previous }

            delete next[name]

            return next
        })

        setSubmissionError('')
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            submitLockRef.current ||
            registration ||
            !availability.canRegister
        ) {
            return
        }

        const validationErrors = validateForm(
            form,
            settings
        )

        setErrors(validationErrors)

        if (Object.keys(validationErrors).length > 0) {
            focusFirstError(validationErrors)
            return
        }

        submitLockRef.current = true

        setIsSubmitting(true)
        setSubmissionError('')
        setFeeChanged(false)

        const controller = new AbortController()

        requestRef.current = controller

        try {
            /*
             * Recheck availability immediately before
             * submitting the registration.
             */

            const latestResponse =
                await getProgramAvailability(
                    program.slug,
                    {
                        signal: controller.signal,
                    }
                )

            if (
                controller.signal.aborted ||
                !mountedRef.current
            ) {
                return
            }

            const latestAvailability =
                resolveAvailability(
                    program,
                    latestResponse
                )

            setAvailability(latestAvailability)

            if (!latestAvailability.canRegister) {
                setSubmissionError(
                    latestAvailability.message
                )

                return
            }

            /*
             * Never submit automatically when the fee
             * has changed since the participant reviewed it.
             */

            if (
                latestAvailability.price !== availability.price ||
                latestAvailability.currency !== availability.currency
            ) {
                setFeeChanged(true)
                return
            }

            const payload = createRegistrationPayload(
                form,
                settings
            )

            const fingerprint = JSON.stringify({
                slug: program.slug,
                payload,
                price: latestAvailability.price,
                currency: latestAvailability.currency,
            })

            /*
             * Preserve the idempotency key for retries
             * of the same registration request.
             */

            if (
                !idempotencyRef.current ||
                idempotencyRef.current.fingerprint !== fingerprint
            ) {
                idempotencyRef.current = {
                    fingerprint,
                    key: createIdempotencyKey(),
                }
            }

            const response = await registerForProgram(
                program.slug,
                payload,
                {
                    signal: controller.signal,

                    idempotencyKey:
                        idempotencyRef.current.key,
                }
            )

            if (
                controller.signal.aborted ||
                !mountedRef.current
            ) {
                return
            }

            const result = normalizeRegistration(response)

            setRegistration(result)

            setForm({ ...INITIAL_FORM })

            idempotencyRef.current = null

            window.scrollTo({
                top: 0,
                behavior: 'instant',
            })
        } catch (error) {
            if (
                controller.signal.aborted ||
                !mountedRef.current ||
                isRequestCancelled(error)
            ) {
                return
            }

            setSubmissionError(
                getSubmissionError(error)
            )
        } finally {
            submitLockRef.current = false

            if (requestRef.current === controller) {
                requestRef.current = null
            }

            if (mountedRef.current) {
                setIsSubmitting(false)
            }
        }
    }

    useEffect(() => {
        if (submissionError || feeChanged) {
            feedbackRef.current?.focus()
        }
    }, [submissionError, feeChanged])

    if (registration) {
        return (
            <RegistrationSuccess
                program={program}
                registration={registration}
                settings={settings}
            />
        )
    }

    return (
        <>
            {isEnabled(settings.showBreadcrumbs) && (
                <RegistrationBreadcrumbs program={program} />
            )}

            <header className="sue-program-registration-header">
                <span className="sue-program-registration-category">
                    <Leaf size={15} aria-hidden="true" />

                    YOUR WELLBEING JOURNEY
                </span>

                <h1>{settings.heading}</h1>

                <p>{settings.description}</p>
                <p className="sue-v2-registration-program-name">{program.title}</p>
            </header>

            <nav className="sue-v2-registration-nav" aria-label="Registration sections">
                <a href="#registration-participant">Participant information</a>
                {isEnabled(settings.showRequirements) && program.requirements.length > 0 &&
                    <a href="#registration-requirements">Requirements</a>}
                <a href="#registration-consent">Consent</a>
                <a href="#registration-summary">Review &amp; submit</a>
            </nav>

            <div className="sue-program-registration-layout">
                <form
                    ref={formRef}
                    id="sue-program-registration-form"
                    className="sue-program-registration-form"
                    noValidate
                    onSubmit={handleSubmit}
                    aria-busy={isSubmitting}
                >
                    {submissionError && (
                        <div
                            ref={feedbackRef}
                            className="sue-program-registration-error"
                            role="alert"
                            tabIndex={-1}
                        >
                            <CircleAlert
                                size={22}
                                aria-hidden="true"
                            />

                            <div>
                                <strong>
                                    Registration Could Not Be Completed
                                </strong>

                                <p>{submissionError}</p>
                            </div>
                        </div>
                    )}

                    {feeChanged && (
                        <div
                            ref={feedbackRef}
                            className="sue-program-registration-warning"
                            role="alert"
                            tabIndex={-1}
                        >
                            <CircleAlert
                                size={22}
                                aria-hidden="true"
                            />

                            <div>
                                <strong>
                                    Registration Fee Updated
                                </strong>

                                <p>
                                    Review the updated fee in
                                    your registration summary
                                    before submitting again.
                                </p>
                            </div>
                        </div>
                    )}

                    <ParticipantInformation
                        form={form}
                        errors={errors}
                        settings={settings}
                        disabled={isSubmitting}
                        onChange={handleChange}
                    />

                    {isEnabled(settings.showRequirements) && (
                        <ParticipationRequirements
                            requirements={program.requirements}
                        />
                    )}

                    <RegistrationConsent
                        form={form}
                        errors={errors}
                        settings={settings}
                        disabled={isSubmitting}
                        onChange={handleChange}
                    />

                    {!availability.canRegister && (
                        <div className="sue-program-registration-warning">
                            <CircleAlert
                                size={20}
                                aria-hidden="true"
                            />

                            <div>
                                <p>{availability.message}</p>

                                <button
                                    type="button"
                                    className="sue-program-registration-text-button"
                                    onClick={onAvailabilityRetry}
                                    disabled={isSubmitting}
                                >
                                    <RefreshCw size={15} />

                                    Check Availability Again
                                </button>
                            </div>
                        </div>
                    )}

                    <Link
                        to={`/programs/${encodeURIComponent(program.slug)}`}
                        className="sue-program-registration-back-link"
                    >
                        <ArrowLeft size={17} aria-hidden="true" />

                        Back to Program Details
                    </Link>
                </form>

                <div className="sue-program-registration-sidebar">
                    <RegistrationSummary
                        program={program}
                        availability={availability}
                        settings={settings}
                        isSubmitting={isSubmitting}
                    />
                </div>
            </div>
        </>
    )
}

/* =========================================================
   MAIN PROGRAM REGISTRATION PAGE
   ========================================================= */

function ProgramRegistrationPage({
    content,
    customer = null,
}) {
    const { slug } = useParams()

    const settings = {
        ...DEFAULT_CONTENT,
        ...(content ?? {}),
    }

    const {
        program,
        availability,
        error,
        isLoading,
        retry,
    } = useRegistrationData(slug)

    useRegistrationTitle(program)

    let pageContent

    if (isLoading) {
        pageContent = <RegistrationLoading />
    } else if (error || !program) {
        pageContent = (
            <RegistrationError
                error={error}
                onRetry={retry}
            />
        )
    } else {
        const resolvedAvailability =
            resolveAvailability(
                program,
                availability
            )

        if (!resolvedAvailability.canRegister) {
            pageContent = (
                <RegistrationUnavailable
                    program={program}
                    availability={resolvedAvailability}
                    onRetry={retry}
                />
            )
        } else {
            pageContent = (
                <ProgramRegistrationForm
                    key={program.slug}
                    program={program}
                    initialAvailability={availability}
                    settings={settings}
                    customer={customer}
                    onAvailabilityRetry={retry}
                />
            )
        }
    }

    return (
        <div className="sue-program-registration-page sue-v2-program-registration">
            <div className="sue-program-registration-container">
                {pageContent}
            </div>
        </div>
    )
}


export default function ProgramRegistrationPageCinematic(props) {
    return (
        <CinematicWellness variant="registration">
            <ProgramRegistrationPage {...props} />
        </CinematicWellness>
    )
}