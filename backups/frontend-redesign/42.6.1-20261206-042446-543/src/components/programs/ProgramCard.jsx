
/* =========================================================
   SUE — Books, Wellness & Growth
   Reusable Wellness Program Card
   File: src/components/programs/ProgramCard.jsx
   ========================================================= */

import { useState } from 'react'
import { Link } from 'react-router-dom'

import {
    ArrowRight,
    CalendarDays,
    Clock,
    Leaf,
    MapPin,
    Monitor,
    Users,
} from 'lucide-react'

import './ProgramCard.css'
import './EditorialPrograms.css'

/* =========================================================
   DELIVERY FORMATS
   ========================================================= */

const DELIVERY_FORMATS = {
    online: {
        label: 'Online',
        icon: Monitor,
    },

    in_person: {
        label: 'In Person',
        icon: MapPin,
    },

    hybrid: {
        label: 'Hybrid',
        icon: Users,
    },
}

/* =========================================================
   FORMAT PROGRAM PRICE
   ========================================================= */

function formatProgramPrice(value) {
    if (value == null || value === '') {
        return null
    }

    const amount = Number(value)

    if (!Number.isFinite(amount) || amount < 0) {
        return null
    }

    if (amount === 0) {
        return 'Free'
    }

    return `KSh ${new Intl.NumberFormat('en-KE', {
        maximumFractionDigits: 2,
    }).format(amount)}`
}

/* =========================================================
   FORMAT PROGRAM DATE
   ========================================================= */

function formatProgramDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return null
    }

    return new Intl.DateTimeFormat('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

/* =========================================================
   PROGRAM IMAGE COMPONENT
   ========================================================= */

function ProgramImage({
    image,
    title,
    imageAlt,
}) {
    const [imageFailed, setImageFailed] =
        useState(false)

    if (!image || imageFailed) {
        return (
            <div
                className="sue-program-image-fallback"
                aria-hidden="true"
            >
                <div className="sue-program-fallback-circle">
                    <Leaf />
                </div>

                <span>
                    Wellness & Growth
                </span>
            </div>
        )
    }

    return (
        <img
            src={image}
            alt={imageAlt || title}
            className="sue-program-image"
            loading="lazy"
            decoding="async"
            width={800}
            height={450}
            onError={() => setImageFailed(true)}
        />
    )
}

/* =========================================================
   PROGRAM METADATA COMPONENT
   ========================================================= */

function ProgramMetaItem({
    icon: Icon,
    children,
}) {
    return (
        <span className="sue-program-meta-item">
            <Icon aria-hidden="true" />

            <span>
                {children}
            </span>
        </span>
    )
}

/* =========================================================
   PROGRAM CARD COMPONENT
   ========================================================= */

function ProgramCard({
    program,
    showPrice = false,
    showCategory = false,
    showDate = false,
    showAvailability = false,
    showRegistration = false,
    className = '',
}) {
    if (!program) {
        return null
    }

    /* =====================================================
       NORMALIZE PROGRAM DATA
       ===================================================== */

    const id = program.id

    const title =
        program.title ||
        program.name ||
        'Wellness Program'

    const slug = program.slug || id

    const description =
        program.shortDescription ||
        program.short_description ||
        program.description ||
        ''

    const category =
        typeof program.category === 'string'
            ? program.category
            : program.category?.name || ''

    const image =
        program.coverImage ||
        program.cover_image ||
        program.image ||
        program.imageUrl ||
        ''

    const imageAlt =
        program.imageAlt ||
        program.image_alt ||
        title

    const duration =
        program.duration ||
        program.durationLabel ||
        program.duration_label ||
        ''

    const rawFormat =
        program.deliveryFormat ||
        program.delivery_format ||
        program.format ||
        program.mode ||
        ''

    const formatKey = String(rawFormat)
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_')

    const deliveryFormat =
        DELIVERY_FORMATS[formatKey] || null

    const location =
        program.location ||
        program.venue ||
        ''

    const price = formatProgramPrice(
        program.price ?? program.fee
    )

    const startDate = formatProgramDate(
        program.startDate ??
        program.start_date
    )

    const status = String(
        program.status || 'active'
    ).toLowerCase()

    const remainingSlots =
        program.remainingSlots ??
        program.remaining_slots ??
        program.availableSlots

    const hasAvailableSlots =
        remainingSlots == null ||
        Number(remainingSlots) > 0

    const isRegistrationOpen =
        (
            program.registrationOpen === true ||
            program.registration_open === true
        ) &&
        hasAvailableSlots &&
        ['active', 'published', 'open'].includes(status)

    const programPath = slug != null
        ? `/programs/${encodeURIComponent(String(slug))}`
        : '/programs'

    const registrationPath = slug != null
        ? `${programPath}/register`
        : '/programs'

    /* =====================================================
       AVAILABILITY LABEL
       ===================================================== */

    let availability = null

    if (status === 'cancelled') {
        availability = {
            label: 'Cancelled',
            type: 'closed',
        }
    } else if (status === 'completed') {
        availability = {
            label: 'Completed',
            type: 'closed',
        }
    } else if (!hasAvailableSlots) {
        availability = {
            label: 'Fully Booked',
            type: 'closed',
        }
    } else if (isRegistrationOpen) {
        availability = {
            label: 'Registration Open',
            type: 'open',
        }
    } else if (status === 'coming_soon') {
        availability = {
            label: 'Coming Soon',
            type: 'upcoming',
        }
    } else {
        availability = {
            label: 'Registration Closed',
            type: 'closed',
        }
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <article
            className={[
                'sue-program-card',
                'sue-v2-program-card',
                className,
            ].filter(Boolean).join(' ')}
        >
            {/* ============================================
                PROGRAM IMAGE
                ============================================ */}

            <div className="sue-program-media">
                <Link
                    to={programPath}
                    className="sue-program-image-link"
                    aria-label={`Learn more about ${title}`}
                >
                    <ProgramImage
                        key={image}
                        image={image}
                        title={title}
                        imageAlt={imageAlt}
                    />
                    <span className="sue-v2-program-discover" aria-hidden="true">
                        Discover <ArrowRight size={20} />
                    </span>
                </Link>

                {showAvailability && availability && (
                    <span
                        className={[
                            'sue-program-badge',
                            `sue-program-badge--${availability.type}`,
                        ].join(' ')}
                    >
                        {availability.label}
                    </span>
                )}
            </div>

            {/* ============================================
                PROGRAM INFORMATION
                ============================================ */}

            <div className="sue-program-information">

                {showCategory && category && (
                    <span className="sue-program-category">
                        {category}
                    </span>
                )}

                <h3 className="sue-program-title">
                    <Link to={programPath}>
                        {title}
                    </Link>
                </h3>

                {description && (
                    <p className="sue-program-description">
                        {description}
                    </p>
                )}

                {/* ========================================
                    PROGRAM METADATA
                    ======================================== */}

                <div className="sue-program-metadata">

                    {duration && (
                        <ProgramMetaItem icon={Clock}>
                            {duration}
                        </ProgramMetaItem>
                    )}

                    {deliveryFormat && (
                        <ProgramMetaItem
                            icon={deliveryFormat.icon}
                        >
                            {deliveryFormat.label}
                        </ProgramMetaItem>
                    )}

                    {location && formatKey !== 'online' && (
                        <ProgramMetaItem icon={MapPin}>
                            {location}
                        </ProgramMetaItem>
                    )}

                    {showDate && startDate && (
                        <ProgramMetaItem icon={CalendarDays}>
                            {startDate}
                        </ProgramMetaItem>
                    )}

                </div>

                {/* ========================================
                    PROGRAM PRICE
                    ======================================== */}

                <div className="sue-v2-program-card-footer">
                {showPrice && price && (
                    <div className="sue-program-pricing">
                        <span className="sue-program-price">
                            {price}
                        </span>

                        {price !== 'Free' && (
                            <span className="sue-program-price-label">
                                per participant
                            </span>
                        )}
                    </div>
                )}

                {/* ========================================
                    PROGRAM ACTIONS
                    ======================================== */}

                <div className="sue-program-actions">

                    <Link
                        to={programPath}
                        className={[
                            'sue-program-button',
                            'sue-program-button--secondary',
                        ].join(' ')}
                        aria-label={`Learn more about ${title}`}
                    >
                        <span>Learn More</span>

                        <ArrowRight aria-hidden="true" />
                    </Link>

                    {showRegistration && isRegistrationOpen && (
                        <Link
                            to={registrationPath}
                            className={[
                                'sue-program-button',
                                'sue-program-button--primary',
                            ].join(' ')}
                            aria-label={`Register for ${title}`}
                        >
                            Register Now
                        </Link>
                    )}

                </div>
                </div>
            </div>
        </article>
    )
}

export default ProgramCard
