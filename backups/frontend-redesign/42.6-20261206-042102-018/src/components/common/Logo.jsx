
/* =========================================================
   SUE — Books, Wellness & Growth
   Brand Logo Component
   File: src/components/common/Logo.jsx
   ========================================================= */

import { useState } from 'react'
import { Link } from 'react-router-dom'

import useWebsiteSettings from '../../hooks/useWebsiteSettings.js'

import './Logo.css'

/* =========================================================
   BRAND ICON
   ========================================================= */

function BrandIcon({ className = '' }) {
    return (
        <svg
            className={`sue-logo-icon ${className}`.trim()}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 84 96"
            fill="none"
            aria-hidden="true"
            focusable="false"
        >
            {/* Botanical stems */}

            <g
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path d="M42 66C44 47 42 29 38 12" />

                <path d="M42 53C31 45 24 36 18 26" />

                <path d="M42 43C52 32 58 22 62 13" />

                <path d="M42 61C52 51 62 46 72 42" />
            </g>

            {/* Botanical leaves */}

            <g
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path
                    className="sue-logo-leaf-light"
                    d="M38 32C24 30 20 19 26 12C38 15 42 23 38 32Z"
                />

                <path
                    className="sue-logo-leaf-dark"
                    d="M39 21C32 11 37 4 45 2C53 11 49 18 39 21Z"
                />

                <path
                    className="sue-logo-leaf-light"
                    d="M29 44C16 46 7 39 8 29C20 27 29 34 29 44Z"
                />

                <path
                    className="sue-logo-leaf-light"
                    d="M49 36C46 23 54 15 63 13C68 25 60 34 49 36Z"
                />

                <path
                    className="sue-logo-leaf-dark"
                    d="M44 55C52 42 64 37 72 42C69 53 56 58 44 55Z"
                />
            </g>

            {/* Open book */}

            <g
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path
                    className="sue-logo-book-fill"
                    d="
                        M42 66
                        C30 57 18 54 7 57
                        V82
                        C20 79 32 82 42 89
                        C52 82 64 79 77 82
                        V57
                        C66 54 54 57 42 66
                        Z
                    "
                />

                {/* Book spine */}

                <path d="M42 66V89" />

                {/* Left page details */}

                <path d="M13 64C22 63 30 66 36 71" />

                <path d="M13 71C22 70 30 73 36 78" />

                <path d="M13 77C22 76 29 79 36 83" />

                {/* Right page details */}

                <path d="M48 71C54 66 62 63 71 64" />

                <path d="M48 78C54 73 62 70 71 71" />

                <path d="M48 83C55 79 62 76 71 77" />

                {/* Outer book cover */}

                <path
                    d="
                        M7 62
                        H3
                        V87
                        C18 84 31 87 42 94
                        C53 87 66 84 81 87
                        V62
                        H77
                    "
                />
            </g>
        </svg>
    )
}

/* =========================================================
   LOGO COMPONENT
   ========================================================= */

function Logo({
    variant = 'default',
    size = 'md',
    showTagline = true,
    iconOnly = false,
    linked = true,
    to = '/',
    className = '',
}) {
    const { configuration } = useWebsiteSettings()

    const websiteName =
        configuration?.general?.websiteName || 'SUE'

    const logoUrl =
        configuration?.branding?.logoUrl || null

    const [failedLogo, setFailedLogo] = useState(null)

    const showCustomLogo =
        logoUrl && failedLogo !== logoUrl

    const logoClassName = [
        'sue-logo',
        `sue-logo--${variant}`,
        `sue-logo--${size}`,
        iconOnly ? 'sue-logo--icon-only' : '',
        linked ? 'sue-logo--linked' : '',
        className,
    ]
        .filter(Boolean)
        .join(' ')

    const content = (
        <>
            {showCustomLogo ? (
                <img
                    className="sue-logo-icon sue-logo-custom-image"
                    src={logoUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedLogo(logoUrl)}
                />
            ) : (
                <BrandIcon />
            )}

            {!iconOnly && (
                <span className="sue-logo-content">
                    <span className="sue-logo-name">
                        {websiteName}<span className="sue-logo-period">.</span>
                    </span>

                    {showTagline && (
                        <span className="sue-logo-tagline">
                            <span>Books</span>

                            <span
                                className="sue-logo-separator"
                                aria-hidden="true"
                            >
                                ·
                            </span>

                            <span>Wellness</span>

                            <span
                                className="sue-logo-separator"
                                aria-hidden="true"
                            >
                                ·
                            </span>

                            <span>Growth</span>
                        </span>
                    )}
                </span>
            )}
        </>
    )

    if (linked) {
        return (
            <Link
                to={to}
                className={logoClassName}
                aria-label={`${websiteName} — Books, Wellness and Growth, Home`}
            >
                {content}
            </Link>
        )
    }

    return (
        <span
            className={logoClassName}
            role="img"
            aria-label={`${websiteName} — Books, Wellness and Growth`}
        >
            {content}
        </span>
    )
}

export default Logo
