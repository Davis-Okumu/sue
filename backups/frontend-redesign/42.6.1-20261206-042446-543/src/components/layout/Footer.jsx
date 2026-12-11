import {
    businessConfig,
    socialConfig,
    paymentsConfig,
} from '../../config/env.js'

import {
    FaInstagram,
    FaFacebookF,
    FaTiktok,
    FaLinkedinIn,
    FaYoutube,
    FaXTwitter,
} from 'react-icons/fa6'


/* =========================================================
   SUE â€” Books, Wellness & Growth
   Website Footer
   File: src/components/layout/Footer.jsx
   ========================================================= */

import { Link } from 'react-router-dom'

import {
    ArrowUp,
    ArrowUpRight,
    Mail,
    Phone,
    MapPin,
    Clock,
    Heart,
    Camera,
    Globe,
} from 'lucide-react'

import Logo from '../common/Logo.jsx'
import useWebsiteSettings from '../../hooks/useWebsiteSettings.js'

import './Footer.css'
import './EditorialLayout.css'

/* =========================================================
   BRAND CONFIGURATION

   Contact information and social media URLs will be
   configured through environment variables.
   ========================================================= */

const DEFAULT_CONTACT_DETAILS = {
    email: businessConfig.email,
    phone: businessConfig.phone,
    location: businessConfig.location,
    businessHours: businessConfig.businessHours,
}

/* =========================================================
   QUICK LINKS
   ========================================================= */

const QUICK_LINKS = [
    {
        label: 'Home',
        path: '/',
    },
    {
        label: 'Shop Books',
        path: '/books',
    },
    {
        label: 'Wellness Programs',
        path: '/programs',
    },
    {
        label: 'Our Blog',
        path: '/blog',
    },
    {
        label: 'About Us',
        path: '/about',
    },
]

/* =========================================================
   CUSTOMER CARE LINKS
   ========================================================= */

const CUSTOMER_CARE_LINKS = [
    {
        label: 'Contact Us',
        path: '/contact',
    },
    {
        label: 'Support Centre',
        path: '/support',
    },
    {
        label: 'Frequently Asked Questions',
        path: '/faq',
    },
    {
        label: 'Delivery & Returns',
        path: '/delivery-returns',
    },
    {
        label: 'My Account',
        path: '/account',
    },
    {
        label: 'My Orders',
        path: '/account/orders',
    },
]

/* =========================================================
   LEGAL LINKS
   ========================================================= */

const LEGAL_LINKS = [
    {
        label: 'Privacy Policy',
        path: '/privacy-policy',
    },
    {
        label: 'Terms & Conditions',
        path: '/terms',
    },
]

/* =========================================================
   SOCIAL MEDIA LINKS
   ========================================================= */

const DEFAULT_SOCIAL_LINKS = [
    {
        label: 'Instagram',
        icon: FaInstagram,
        url: socialConfig.instagram,
    },
    {
        label: 'Facebook',
        icon: FaFacebookF,
        url: socialConfig.facebook,
    },
    {
        label: 'TikTok',
        icon: FaTiktok,
        url: socialConfig.tiktok,
    },
    {
        label: 'LinkedIn',
        icon: FaLinkedinIn,
        url: socialConfig.linkedin,
    },
    {
        label: 'YouTube',
        icon: FaYoutube,
        url: socialConfig.youtube,
    },
    {
        label: 'X',
        icon: FaXTwitter,
        url: socialConfig.x,
    },
].filter((item) => {
    try {
        return new URL(item.url).protocol === 'https:'
    } catch {
        return false
    }
})

/* =========================================================
   PAYMENT METHODS

   Only display payment methods explicitly enabled
   through the frontend configuration.
   ========================================================= */

const ENABLED_PAYMENT_METHODS =
    paymentsConfig.enabled
        ? paymentsConfig.methods
            .filter(
                (method) =>
                    typeof method === 'string'
            )
            .map(
                (method) =>
                    method.trim().toLowerCase()
            )
            .filter(Boolean)
        : []

const PAYMENT_METHODS = [
    {
        id: 'mpesa',
        label: 'M-PESA',
    },
    {
        id: 'visa',
        label: 'VISA',
    },
    {
        id: 'mastercard',
        label: 'Mastercard',
    },
].filter((method) => (
    ENABLED_PAYMENT_METHODS.includes(method.id)
))

/* =========================================================
   FOOTER LINK GROUP
   ========================================================= */

function FooterLinkGroup({
    title,
    links,
    id,
}) {
    return (
        <nav
            className="sue-footer-link-group"
            aria-labelledby={id}
        >
            <h2
                id={id}
                className="sue-footer-heading"
            >
                {title}
            </h2>

            <ul className="sue-footer-link-list">
                {links.map((item) => (
                    <li key={item.path}>
                        <Link
                            to={item.path}
                            className="sue-footer-link"
                        >
                            {item.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    )
}

/* =========================================================
   SOCIAL MEDIA COMPONENT
   ========================================================= */

function useFooterConfiguration() {
    const { configuration } = useWebsiteSettings()

    const business = configuration?.business
    const social = configuration?.social

    const contact = business
        ? {
            email: business.contactEmail,
            phone: business.contactPhone,
            location: business.businessAddress,
            businessHours: business.businessHours,
        }
        : DEFAULT_CONTACT_DETAILS

    const links = social
        ? [
            {
                label: 'Instagram',
                icon: FaInstagram,
                url: social.instagram,
            },
            {
                label: 'Facebook',
                icon: FaFacebookF,
                url: social.facebook,
            },
            {
                label: 'TikTok',
                icon: FaTiktok,
                url: social.tiktok,
            },
            {
                label: 'LinkedIn',
                icon: FaLinkedinIn,
                url: social.linkedin,
            },
            {
                label: 'YouTube',
                icon: FaYoutube,
                url: social.youtube,
            },
            {
                label: 'X',
                icon: FaXTwitter,
                url: social.x,
            },
        ].filter((item) => Boolean(item.url))
        : DEFAULT_SOCIAL_LINKS

    return {
        contact,
        links,
        websiteName:
            configuration?.general?.websiteName || 'SUE',
    }
}

function FooterSocialLinks() {
    const {
        contact: CONTACT_DETAILS,
        links: SOCIAL_LINKS,
    } = useFooterConfiguration()
    if (!SOCIAL_LINKS.length && !CONTACT_DETAILS.email) {
        return null
    }

    return (
        <div
            className="sue-footer-socials"
            aria-label="Connect with SUE"
        >
            {SOCIAL_LINKS.map((item) => {
                const Icon = item.icon

                return (
                    <a
                        key={item.label}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sue-footer-social-link"
                        aria-label={`${item.label} (opens in a new tab)`}
                        title={item.label}
                    >
                        <Icon aria-hidden="true" />
                    </a>
                )
            })}

            {CONTACT_DETAILS.email && (
                <a
                    href={`mailto:${CONTACT_DETAILS.email}`}
                    className="sue-footer-social-link"
                    aria-label="Email SUE"
                    title="Email us"
                >
                    <Mail aria-hidden="true" />
                </a>
            )}
        </div>
    )
}

/* =========================================================
   PAYMENT METHODS COMPONENT
   ========================================================= */

function FooterPaymentMethods() {
    if (!PAYMENT_METHODS.length) {
        return null
    }

    return (
        <div className="sue-footer-payments">
            <h3 className="sue-footer-payment-heading">
                Payment Methods
            </h3>

            <div className="sue-footer-payment-list">
                {PAYMENT_METHODS.map((method) => (
                    <span
                        key={method.id}
                        className={[
                            'sue-footer-payment-badge',
                            `sue-footer-payment-badge--${method.id}`,
                        ].join(' ')}
                    >
                        {method.id === 'mastercard' && (
                            <span
                                className="sue-footer-mastercard-symbol"
                                aria-hidden="true"
                            >
                                <span />
                                <span />
                            </span>
                        )}

                        <span>{method.label}</span>
                    </span>
                ))}
            </div>
        </div>
    )
}

/* =========================================================
   FOOTER COMPONENT
   ========================================================= */

function Footer({
    customer = null,
}) {
    const {
        contact: CONTACT_DETAILS,
        websiteName,
    } = useFooterConfiguration()
    const currentYear = new Date().getFullYear()

    const customerCareLinks = CUSTOMER_CARE_LINKS.map(
        (item) => {
            if (!customer && item.path.startsWith('/account')) {
                return {
                    ...item,
                    path: `/login?redirect=${encodeURIComponent(
                        item.path
                    )}`,
                }
            }

            return item
        }
    )

    /* =====================================================
       BACK TO TOP
       ===================================================== */

    function handleBackToTop() {
        const prefersReducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)'
        ).matches

        window.scrollTo({
            top: 0,
            behavior: prefersReducedMotion
                ? 'instant'
                : 'smooth',
        })
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <footer className="sue-footer sue-v2-footer">
            <div className="sue-footer-container">

                {/* ========================================
                    MAIN FOOTER CONTENT
                    ======================================== */}

                <div className="sue-v2-footer-feature">

                    {/* Brand information */}

                    <div className="sue-footer-brand">
                        <Logo
                            variant="light"
                            size="lg"
                        />

                        <p className="sue-footer-brand-description">
                            A space to read, reflect and grow.
                            Discover inspiring books and meaningful
                            wellness experiences that encourage
                            personal growth and emotional wellbeing.
                        </p>

                        <FooterSocialLinks />
                    </div>

                    <div className="sue-v2-footer-picture" aria-hidden="true" />
                </div>

                <div className="sue-footer-main sue-v2-footer-links">
                    {/* Quick links */}

                    <FooterLinkGroup
                        id="footer-quick-links"
                        title="Quick Links"
                        links={QUICK_LINKS}
                    />

                    {/* Customer care */}

                    <FooterLinkGroup
                        id="footer-customer-care"
                        title="Customer Care"
                        links={customerCareLinks}
                    />

                    {/* Contact information */}

                    <div className="sue-footer-contact">
                        <h2 className="sue-footer-heading">
                            Get in Touch
                        </h2>

                        <address className="sue-footer-address">
                            {CONTACT_DETAILS.location && (
                                <div className="sue-footer-contact-item">
                                    <MapPin aria-hidden="true" />

                                    <span>
                                        {CONTACT_DETAILS.location}
                                    </span>
                                </div>
                            )}

                            {CONTACT_DETAILS.email && (
                                <div className="sue-footer-contact-item">
                                    <Mail aria-hidden="true" />

                                    <a
                                        href={`mailto:${CONTACT_DETAILS.email}`}
                                    >
                                        {CONTACT_DETAILS.email}
                                    </a>
                                </div>
                            )}

                            {CONTACT_DETAILS.phone && (
                                <div className="sue-footer-contact-item">
                                    <Phone aria-hidden="true" />

                                    <a
                                        href={`tel:${CONTACT_DETAILS.phone.replace(
                                            /[^\d+]/g,
                                            ''
                                        )
                                            }`}
                                    >
                                        {CONTACT_DETAILS.phone}
                                    </a>
                                </div>
                            )}

                            {CONTACT_DETAILS.businessHours && (
                                <div className="sue-footer-contact-item">
                                    <Clock aria-hidden="true" />

                                    <span>
                                        {CONTACT_DETAILS.businessHours}
                                    </span>
                                </div>
                            )}
                        </address>

                        <Link
                            to="/contact"
                            className="sue-footer-contact-link"
                        >
                            Contact our team

                            <ArrowUpRight aria-hidden="true" />
                        </Link>

                    </div>
                </div>

                <div className="sue-v2-footer-utility">
                    <FooterPaymentMethods />
                    <button
                        type="button"
                        className="sue-footer-back-to-top"
                        onClick={handleBackToTop}
                        aria-label="Back to top of page"
                    >
                        <span>Back to top</span>

                        <span className="sue-footer-back-to-top-icon">
                            <ArrowUp aria-hidden="true" />
                        </span>
                    </button>
                </div>

                {/* ========================================
                    FOOTER DIVIDER
                    ======================================== */}

                <div
                    className="sue-footer-divider"
                    aria-hidden="true"
                />

                {/* ========================================
                    FOOTER BOTTOM
                    ======================================== */}

                <div className="sue-footer-bottom">

                    {/* Copyright */}

                    <div className="sue-footer-copyright">
                        <p>
                            Â© {currentYear} {websiteName}.
                            All rights reserved.
                        </p>

                        <p className="sue-footer-made-with">
                            Made with

                            <Heart aria-hidden="true" />

                            for a healthier mind.
                        </p>
                    </div>

                    {/* Legal navigation */}

                    <nav
                        className="sue-footer-legal"
                        aria-label="Legal information"
                    >
                        {LEGAL_LINKS.map((item) => (
                            <Link
                                key={item.path}
                                to={item.path}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    {/* Back to top */}


                </div>
            </div>
        </footer>
    )
}

export default Footer

