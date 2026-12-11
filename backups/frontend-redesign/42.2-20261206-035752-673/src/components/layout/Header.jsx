
import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import {
    Link,
    NavLink,
    useLocation,
    useNavigate,
} from 'react-router-dom'

import {
    ArrowRight,
    Bell,
    BookOpen,
    ChevronDown,
    CircleAlert,
    Leaf,
    LoaderCircle,
    LogIn,
    LogOut,
    Menu,
    Search,
    ShieldCheck,
    ShoppingBag,
    UserRound,
    UserRoundPlus,
    X,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import {
    useOptionalCart,
} from '../../hooks/useCart.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './Header.css'
import './EditorialLayout.css'

/* =========================================================
   SUE — STOREFRONT HEADER
   ========================================================= */

const DEFAULT_NAVIGATION = [
    {
        id: 'home',
        label: 'Home',
        path: '/',
    },
    {
        id: 'books',
        label: 'Books',
        path: '/books',
    },
    {
        id: 'programs',
        label: 'Programs',
        path: '/programs',
    },
    {
        id: 'blog',
        label: 'Blog',
        path: '/blog',
    },
    {
        id: 'about',
        label: 'About',
        path: '/about',
    },
    {
        id: 'contact',
        label: 'Contact',
        path: '/contact',
    },
]

const DEFAULT_CONTENT = {
    brandName: 'SUE.',
    brandTagline: 'Books · Wellness · Growth',
    logoUrl: '',
    logoAlt: 'SUE — Books, Wellness and Growth',

    showSearch: true,
    showCart: true,
    showAccount: true,
    showTagline: true,

    showOrders: true,
    showPrograms: true,
    showPreferences: true,
    showSecurity: true,
    showRegistration: true,

    sticky: true,

    searchHeading: 'Find your next read',

    searchDescription:
        'Explore books by title, author or keyword.',

    searchPlaceholder: 'Search our books...',

    searchButtonLabel: 'Search Books',

    guestHeading: 'Welcome to SUE',

    guestDescription:
        'Sign in to manage your purchases and wellness program registrations.',

    loginLabel: 'Sign In',
    registrationLabel: 'Create an Account',
    logoutLabel: 'Sign Out',
}

const ACCOUNT_LINKS = [
    {
        id: 'account',
        label: 'My Account',
        path: '/account',
        icon: UserRound,
    },
    {
        id: 'orders',
        label: 'My Orders',
        path: '/account/orders',
        icon: ShoppingBag,
        feature: 'showOrders',
    },
    {
        id: 'programs',
        label: 'My Programs',
        path: '/account/programs',
        icon: Leaf,
        feature: 'showPrograms',
    },
    {
        id: 'preferences',
        label: 'Preferences',
        path: '/account?section=preferences',
        icon: Bell,
        feature: 'showPreferences',
    },
    {
        id: 'security',
        label: 'Account Security',
        path: '/account?section=security',
        icon: ShieldCheck,
        feature: 'showSecurity',
    },
]

/* =========================================================
   CONTENT HELPERS
   ========================================================= */

function normalizeContent(content) {
    const source =
        content &&
            typeof content === 'object' &&
            !Array.isArray(content)
            ? content
            : {}

    return {
        ...DEFAULT_CONTENT,
        ...source,
    }
}

function normalizeInternalPath(value) {
    if (typeof value !== 'string') {
        return null
    }

    const path = value.trim()

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        /[\\\u0000-\u0020\u007f]/.test(path) ||
        /%2f|%5c|%00/i.test(path)
    ) {
        return null
    }

    try {
        const origin = 'https://sue.invalid'

        const url = new URL(path, origin)

        if (
            url.origin !== origin ||
            url.pathname.startsWith('//')
        ) {
            return null
        }

        return (
            url.pathname +
            url.search +
            url.hash
        )
    } catch {
        return null
    }
}

function normalizeImageUrl(value) {
    if (typeof value !== 'string') {
        return ''
    }

    const url = value.trim()

    if (!url) {
        return ''
    }

    if (url.startsWith('/')) {
        return normalizeInternalPath(url) || ''
    }

    try {
        const parsed = new URL(url)

        return (
            parsed.protocol === 'https:' &&
            !parsed.username &&
            !parsed.password
        )
            ? parsed.href
            : ''
    } catch {
        return ''
    }
}

function normalizeNavigation(navigation) {
    const source = Array.isArray(navigation)
        ? navigation
        : Array.isArray(navigation?.items)
            ? navigation.items
            : DEFAULT_NAVIGATION

    return source
        .filter((item) =>
            item &&
            item.enabled !== false &&
            item.visible !== false &&
            item.isActive !== false
        )
        .map((item, index) => {
            const label = String(
                item.label ??
                item.title ??
                item.name ??
                ''
            ).trim()

            const path = normalizeInternalPath(
                item.path ??
                item.href ??
                item.to ??
                item.url
            )

            const order = Number(
                item.sortOrder ?? index
            )

            return {
                id: String(
                    item.id ??
                    `${path}-${index}`
                ),
                label,
                path,
                sortOrder:
                    Number.isFinite(order)
                        ? order
                        : index,
            }
        })
        .filter((item) =>
            item.label && item.path
        )
        .sort((first, second) =>
            first.sortOrder - second.sortOrder
        )
}

/* =========================================================
   CUSTOMER HELPERS
   ========================================================= */

function getCustomerName(customer) {
    return (
        customer?.fullName ||
        customer?.name ||
        [
            customer?.firstName,
            customer?.lastName,
        ].filter(Boolean).join(' ') ||
        'Customer'
    )
}

function getCustomerInitials(customer) {
    return getCustomerName(customer)
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) =>
            Array.from(part)[0]?.toUpperCase()
        )
        .join('') || 'C'
}

function normalizeCartCount(value) {
    const count = Number(value)

    if (
        !Number.isFinite(count) ||
        count < 0
    ) {
        return 0
    }

    return Math.floor(count)
}

function getCartCount(cart, providedCount) {
    if (
        providedCount !== undefined &&
        providedCount !== null
    ) {
        return normalizeCartCount(
            providedCount
        )
    }

    const count =
        cart?.cartCount ??
        cart?.itemCount ??
        cart?.totalItems ??
        cart?.totalQuantity ??
        cart?.summary?.totalQuantity ??
        cart?.totals?.totalQuantity

    if (
        count !== undefined &&
        count !== null
    ) {
        return normalizeCartCount(count)
    }

    const items =
        cart?.items ??
        cart?.cartItems ??
        cart?.cart?.items

    if (!Array.isArray(items)) {
        return 0
    }

    return items.reduce(
        (total, item) =>
            total +
            normalizeCartCount(
                item?.quantity
            ),
        0
    )
}

function getAccountLinks(content) {
    return ACCOUNT_LINKS.filter(
        (item) =>
            !item.feature ||
            content[item.feature] !== false
    )
}

/* =========================================================
   BRAND LOGO
   ========================================================= */

function HeaderBrand({ content, onNavigate }) {
    const imageUrl =
        normalizeImageUrl(content.logoUrl)

    const [failedImage, setFailedImage] =
        useState('')

    const showImage =
        imageUrl &&
        failedImage !== imageUrl

    return (
        <Link
            to="/"
            className="sue-header-brand"
            aria-label="SUE home"
            onClick={onNavigate}
        >
            {showImage ? (
                <img
                    src={imageUrl}
                    alt={content.logoAlt}
                    className="sue-header-brand-image"
                    onError={() =>
                        setFailedImage(imageUrl)
                    }
                />
            ) : (
                <div className="sue-header-brand-lockup">
                    <div
                        className="sue-header-brand-symbol"
                        aria-hidden="true"
                    >
                        <BookOpen
                            size={35}
                            strokeWidth={1.35}
                        />

                        <Leaf
                            size={19}
                            strokeWidth={1.5}
                            className="sue-header-brand-leaf"
                        />
                    </div>

                    <div className="sue-header-brand-copy">
                        <span className="sue-header-brand-name">
                            {content.brandName}
                        </span>

                        {content.showTagline && (
                            <span className="sue-header-brand-tagline">
                                {content.brandTagline}
                            </span>
                        )}
                    </div>
                </div>
            )}
        </Link>
    )
}

/* =========================================================
   DESKTOP NAVIGATION
   ========================================================= */

function HeaderNavigation({
    navigation,
    mobile = false,
    onNavigate,
}) {
    return (
        <nav
            className={
                mobile
                    ? 'sue-header-mobile-navigation'
                    : 'sue-header-navigation'
            }
            aria-label={
                mobile
                    ? 'Mobile navigation'
                    : 'Main navigation'
            }
        >
            {navigation.map((item, index) => (
                <NavLink
                    key={`${item.id}-${index}`}
                    to={item.path}
                    end={item.path === '/'}
                    className={({ isActive }) =>
                        'sue-header-nav-link' +
                        (
                            isActive
                                ? ' is-active'
                                : ''
                        )
                    }
                    onClick={onNavigate}
                >
                    {mobile && (
                        <span className="sue-v2-nav-index" aria-hidden="true">
                            {String(index + 1).padStart(2, '0')}
                        </span>
                    )}
                    <span>{item.label}</span>

                    {mobile && (
                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    )}
                </NavLink>
            ))}
        </nav>
    )
}

/* =========================================================
   HEADER ICON BUTTON
   ========================================================= */

function HeaderIconButton({
    children,
    label,
    onClick,
    className = '',
    expanded,
    controls,
    hasPopup,
    disabled = false,
}) {
    return (
        <button
            type="button"
            className={
                `sue-header-icon-button ${className}`
            }
            aria-label={label}
            aria-expanded={expanded}
            aria-controls={controls}
            aria-haspopup={hasPopup}
            title={label}
            disabled={disabled}
            onClick={onClick}
        >
            {children}
        </button>
    )
}

/* =========================================================
   CUSTOMER AVATAR
   ========================================================= */

function CustomerAvatar({
    customer,
    large = false,
}) {
    return (
        <span
            className={
                'sue-header-avatar' +
                (
                    large
                        ? ' sue-header-avatar--large'
                        : ''
                )
            }
            aria-hidden="true"
        >
            {getCustomerInitials(customer)}
        </span>
    )
}

/* =========================================================
   ACCOUNT MENU CONTENT
   ========================================================= */

function AccountMenuContent({
    auth,
    customer,
    authenticated,
    initializing,
    content,
    onNavigate,
    onLogout,
    logoutBusy,
    logoutError,
}) {
    const accountLinks =
        getAccountLinks(content)

    if (initializing) {
        return (
            <div
                className="sue-header-account-loading"
                role="status"
            >
                <LoaderCircle
                    size={23}
                    className="sue-header-spinner"
                    aria-hidden="true"
                />

                <span>Checking your session...</span>
            </div>
        )
    }

    if (!authenticated) {
        return (
            <div className="sue-header-guest-content">
                <div className="sue-header-guest-icon">
                    <UserRound
                        size={26}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                </div>

                <h2>{content.guestHeading}</h2>

                <p>{content.guestDescription}</p>

                <Link
                    to="/login"
                    className="sue-header-primary-link"
                    onClick={onNavigate}
                >
                    <LogIn
                        size={18}
                        aria-hidden="true"
                    />

                    {content.loginLabel}
                </Link>

                {content.showRegistration && (
                    <Link
                        to="/register"
                        className="sue-header-secondary-link"
                        onClick={onNavigate}
                    >
                        <UserRoundPlus
                            size={18}
                            aria-hidden="true"
                        />

                        {content.registrationLabel}
                    </Link>
                )}

                {auth?.authAvailable !== true && (
                    <p className="sue-header-account-notice">
                        Customer authentication is
                        currently unavailable.
                    </p>
                )}
            </div>
        )
    }

    return (
        <>
            <div className="sue-header-account-identity">
                <CustomerAvatar
                    customer={customer}
                    large
                />

                <div className="sue-header-account-identity-copy">
                    <strong>
                        {getCustomerName(customer)}
                    </strong>

                    <span>{customer.email}</span>
                </div>
            </div>

            <div className="sue-header-account-links">
                {accountLinks.map((item) => {
                    const Icon = item.icon

                    return (
                        <Link
                            key={item.id}
                            to={item.path}
                            className="sue-header-account-link"
                            onClick={onNavigate}
                        >
                            <Icon
                                size={19}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />

                            <span>{item.label}</span>
                        </Link>
                    )
                })}
            </div>

            <div className="sue-header-account-footer">
                {logoutError && (
                    <div
                        className="sue-header-account-error"
                        role="alert"
                    >
                        <CircleAlert
                            size={17}
                            aria-hidden="true"
                        />

                        <span>{logoutError}</span>
                    </div>
                )}

                <button
                    type="button"
                    className={
                        'sue-header-account-link ' +
                        'sue-header-account-link--logout'
                    }
                    disabled={
                        logoutBusy ||
                        auth?.isSubmitting
                    }
                    onClick={onLogout}
                >
                    {logoutBusy ? (
                        <LoaderCircle
                            size={19}
                            className="sue-header-spinner"
                            aria-hidden="true"
                        />
                    ) : (
                        <LogOut
                            size={19}
                            aria-hidden="true"
                        />
                    )}

                    <span>
                        {logoutBusy
                            ? 'Signing out...'
                            : content.logoutLabel}
                    </span>
                </button>
            </div>
        </>
    )
}

/* =========================================================
   NATIVE DIALOG MANAGEMENT
   ========================================================= */

function HeaderDialog({
    open,
    onClose,
    className = '',
    titleId,
    children,
}) {
    const dialogRef = useRef(null)

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return undefined
        }

        if (open && !dialog.open) {
            dialog.showModal()
        }

        if (!open && dialog.open) {
            dialog.close()
        }

        return () => {
            if (dialog.open) {
                dialog.close()
            }
        }
    }, [open])

    return (
        <dialog
            ref={dialogRef}
            className={
                `sue-header-dialog ${className}`
            }
            aria-labelledby={titleId}
            onCancel={(event) => {
                event.preventDefault()
                onClose()
            }}
            onClick={(event) => {
                if (
                    event.target ===
                    event.currentTarget
                ) {
                    onClose()
                }
            }}
        >
            {children}
        </dialog>
    )
}

/* =========================================================
   SEARCH DIALOG
   ========================================================= */

function HeaderSearchDialog({
    open,
    content,
    onClose,
    onSearch,
}) {
    const [query, setQuery] =
        useState('')

    const inputId = useId()
    const titleId = useId()
    const searchInputRef = useRef(null)

    useEffect(() => {
        if (!open) return undefined
        const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus())
        return () => window.cancelAnimationFrame(frame)
    }, [open])

    function handleSubmit(event) {
        event.preventDefault()

        const search = query.trim()

        if (!search) {
            return
        }

        onSearch(search)

        setQuery('')
    }

    return (
        <HeaderDialog
            open={open}
            onClose={onClose}
            titleId={titleId}
            className="sue-header-search-dialog sue-v2-dialog sue-v2-search"
        >
            <div className="sue-v2-search-spread">
                <div className="sue-v2-search-photo" aria-hidden="true" />
                <div className="sue-header-search-content">
                <div className="sue-header-dialog-heading">
                    <div>
                        <span className="sue-header-eyebrow">
                            Discover SUE
                        </span>

                        <h2 id={titleId}>
                            {content.searchHeading}
                        </h2>
                    </div>

                    <HeaderIconButton
                        label="Close search"
                        onClick={onClose}
                    >
                        <X
                            size={23}
                            aria-hidden="true"
                        />
                    </HeaderIconButton>
                </div>

                <p>
                    {content.searchDescription}
                </p>

                <form
                    className="sue-header-search-form"
                    onSubmit={handleSubmit}
                >
                    <label
                        htmlFor={inputId}
                        className="sue-header-visually-hidden"
                    >
                        Search books
                    </label>

                    <div className="sue-header-search-input">
                        <Search
                            size={21}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <input
                            ref={searchInputRef}
                            id={inputId}
                            type="search"
                            value={query}
                            maxLength={200}
                            placeholder={
                                content.searchPlaceholder
                            }
                            autoComplete="off"
                            onChange={(event) =>
                                setQuery(
                                    event.target.value
                                )
                            }
                        />

                        {query && (
                            <button
                                type="button"
                                className="sue-header-clear-search"
                                aria-label="Clear search"
                                onClick={() =>
                                    setQuery('')
                                }
                            >
                                <X size={18} />
                            </button>
                        )}
                    </div>

                    <button
                        type="submit"
                        className="sue-header-search-submit"
                        disabled={!query.trim()}
                    >
                        {content.searchButtonLabel}

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </button>
                </form>

                <div className="sue-v2-search-prompts" aria-label="Search suggestions">
                    <span>Try searching for</span>
                    {['Mindfulness', 'Personal growth', 'Wellbeing'].map((term) => (
                        <button key={term} type="button" onClick={() => { setQuery(''); onSearch(term) }}>
                            {term}
                        </button>
                    ))}
                </div>

                <div className="sue-header-search-footer">
                    <Link
                        to="/books"
                        onClick={onClose}
                    >
                        Browse all books

                        <ArrowRight
                            size={16}
                            aria-hidden="true"
                        />
                    </Link>
                </div>
                </div>
            </div>
        </HeaderDialog>
    )
}

/* =========================================================
   MOBILE NAVIGATION DRAWER
   ========================================================= */

function MobileNavigation({
    open,
    navigation,
    content,
    auth,
    customer,
    authenticated,
    initializing,
    onClose,
    onLogout,
    logoutBusy,
    logoutError,
}) {
    const titleId = useId()

    return (
        <HeaderDialog
            open={open}
            onClose={onClose}
            titleId={titleId}
            className="sue-header-mobile-dialog sue-v2-dialog sue-v2-discovery"
        >
            <div className="sue-header-mobile-content">
                <div className="sue-header-mobile-top">
                    <HeaderBrand content={content} onNavigate={onClose} />

                    <HeaderIconButton
                        label="Close navigation"
                        onClick={onClose}
                    >
                        <X
                            size={24}
                            aria-hidden="true"
                        />
                    </HeaderIconButton>
                </div>

                <h2
                    id={titleId}
                    className="sue-header-visually-hidden"
                >
                    Website navigation
                </h2>

                <div className="sue-header-mobile-body">
                    <div className="sue-v2-discovery-cover" aria-hidden="true">
                        <span>Discover SUE</span>
                    </div>
                    <span className="sue-header-mobile-label">
                        Explore SUE
                    </span>

                    <HeaderNavigation
                        navigation={navigation}
                        mobile
                        onNavigate={onClose}
                    />

                    {content.showAccount && (
                        <section className="sue-header-mobile-account">
                            <span className="sue-header-mobile-label">
                                Customer Account
                            </span>

                            <AccountMenuContent
                                auth={auth}
                                customer={customer}
                                authenticated={authenticated}
                                initializing={initializing}
                                content={content}
                                onNavigate={onClose}
                                onLogout={onLogout}
                                logoutBusy={logoutBusy}
                                logoutError={logoutError}
                            />
                        </section>
                    )}
                </div>

                <div className="sue-header-mobile-bottom">
                    {content.brandTagline}
                </div>
            </div>
        </HeaderDialog>
    )
}

/* =========================================================
   MAIN HEADER
   ========================================================= */

export default function Header({
    navigation: providedNavigation,
    content: providedContent,
    customer: providedCustomer,
    cartCount: providedCartCount,
    onCartClick,
    className = '',
}) {
    const auth = useOptionalAuth()

    const cart = useOptionalCart()

    const location = useLocation()

    const navigate = useNavigate()

    const accountId = useId()

    const accountRef = useRef(null)

    const accountButtonRef = useRef(null)

    const mountedRef = useRef(false)

    const logoutLockRef = useRef(false)

    const [openPanel, setOpenPanel] =
        useState(null)

    const [logoutBusy, setLogoutBusy] =
        useState(false)

    const [logoutError, setLogoutError] =
        useState('')

    const content =
        normalizeContent(providedContent)

    const navigation =
        normalizeNavigation(
            providedNavigation
        )

    const cartCount =
        getCartCount(
            cart,
            providedCartCount
        )

    const customer =
        auth?.customer ??
        (
            !auth
                ? providedCustomer
                : null
        )

    const initializing =
        auth?.isInitializing === true

    const authenticated =
        auth?.authAvailable === true &&
        auth?.isMock !== true &&
        auth?.isAuthenticated === true &&
        auth?.status === 'authenticated' &&
        !auth?.requiresEmailVerification &&
        Boolean(customer)

    const accountOpen =
        openPanel === 'account'

    const searchOpen =
        openPanel === 'search'

    const mobileOpen =
        openPanel === 'mobile'

    /* =====================================================
       COMPONENT LIFECYCLE
       ===================================================== */

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    /* =====================================================
       CLOSE MENUS AFTER NAVIGATION
       ===================================================== */

    useEffect(() => {
        const frame = window.requestAnimationFrame(
            () => {
                setOpenPanel(null)
                setLogoutError('')
            }
        )

        return () =>
            window.cancelAnimationFrame(frame)
    }, [
        location.pathname,
        location.search,
        location.hash,
    ])

    /* =====================================================
       ACCOUNT OUTSIDE CLICK AND ESCAPE
       ===================================================== */

    useEffect(() => {
        if (!accountOpen) {
            return undefined
        }

        function handlePointerDown(event) {
            if (
                accountRef.current &&
                !accountRef.current.contains(
                    event.target
                )
            ) {
                setOpenPanel(null)
            }
        }

        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                event.preventDefault()

                setOpenPanel(null)

                accountButtonRef.current
                    ?.querySelector('button')
                    ?.focus()
            }
        }

        document.addEventListener(
            'pointerdown',
            handlePointerDown
        )

        document.addEventListener(
            'keydown',
            handleKeyDown
        )

        return () => {
            document.removeEventListener(
                'pointerdown',
                handlePointerDown
            )

            document.removeEventListener(
                'keydown',
                handleKeyDown
            )
        }
    }, [accountOpen])

    /* =====================================================
       RESPONSIVE PANEL CLEANUP
       ===================================================== */

    useEffect(() => {
        const desktop =
            window.matchMedia(
                '(min-width: 1025px)'
            )

        function handleChange(event) {
            if (event.matches) {
                setOpenPanel((current) =>
                    current === 'mobile'
                        ? null
                        : current
                )
            }
        }

        desktop.addEventListener(
            'change',
            handleChange
        )

        return () => {
            desktop.removeEventListener(
                'change',
                handleChange
            )
        }
    }, [])

    /* =====================================================
       MOBILE SCROLL LOCK
       ===================================================== */

    useEffect(() => {
        if (!mobileOpen && !searchOpen) {
            return undefined
        }

        const previousOverflow =
            document.body.style.overflow

        document.body.style.overflow =
            'hidden'

        return () => {
            document.body.style.overflow =
                previousOverflow
        }
    }, [mobileOpen, searchOpen])

    /* =====================================================
       PANEL ACTIONS
       ===================================================== */

    function closePanels() {
        setOpenPanel(null)
    }

    function togglePanel(panel) {
        setLogoutError('')

        setOpenPanel((current) =>
            current === panel
                ? null
                : panel
        )
    }

    /* =====================================================
       SEARCH ACTION
       ===================================================== */

    function handleSearch(query) {
        const search = String(query)
            .trim()
            .slice(0, 200)

        if (!search) {
            return
        }

        const params =
            new URLSearchParams()

        params.set('search', search)

        closePanels()

        navigate(
            `/books?${params.toString()}`
        )
    }

    /* =====================================================
       CART ACTION
       ===================================================== */

    function handleCartClick() {
        closePanels()

        if (
            typeof onCartClick === 'function'
        ) {
            onCartClick()

            return
        }

        if (
            typeof cart?.openCart === 'function'
        ) {
            cart.openCart()

            return
        }

        navigate('/cart')
    }

    /* =====================================================
       LOGOUT ACTION
       ===================================================== */

    async function handleLogout() {
        if (
            !authenticated ||
            logoutLockRef.current ||
            auth?.isSubmitting ||
            typeof auth?.logout !== 'function'
        ) {
            return
        }

        logoutLockRef.current = true

        setLogoutBusy(true)

        setLogoutError('')

        try {
            await auth.logout()

            if (!mountedRef.current) {
                return
            }

            closePanels()

            navigate('/login', {
                replace: true,
            })
        } catch (error) {
            if (
                mountedRef.current &&
                !isRequestCancelled(error)
            ) {
                setLogoutError(
                    'Unable to sign out. Please try again.'
                )
            }
        } finally {
            logoutLockRef.current = false

            if (mountedRef.current) {
                setLogoutBusy(false)
            }
        }
    }

    /* =====================================================
       RENDER HEADER
       ===================================================== */

    return (
        <>
            <header
                className={[
                    'sue-header',
                    'sue-v2-header',
                    content.sticky
                        ? 'sue-header--sticky'
                        : '',
                    className,
                ].filter(Boolean).join(' ')}
            >
                <div className="sue-v2-masthead">
                    <HeaderIconButton
                        label="Open navigation"
                        className="sue-v2-explore-trigger"
                        expanded={mobileOpen}
                        hasPopup="dialog"
                        onClick={() =>
                            togglePanel('mobile')
                        }
                    >
                        <Menu
                            size={25}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />
                        <span className="sue-v2-explore-label">Explore</span>
                    </HeaderIconButton>

                    <HeaderBrand
                        content={content}
                    />

                    <div className="sue-header-actions">
                        {content.showSearch && (
                            <HeaderIconButton
                                label="Search books"
                                expanded={searchOpen}
                                hasPopup="dialog"
                                onClick={() =>
                                    togglePanel('search')
                                }
                            >
                                <Search
                                    size={23}
                                    strokeWidth={1.7}
                                    aria-hidden="true"
                                />
                            </HeaderIconButton>
                        )}

                        {content.showCart && (
                            <HeaderIconButton
                                label={
                                    `Shopping cart, ${cartCount} items`
                                }
                                className="sue-header-cart-button"
                                onClick={handleCartClick}
                            >
                                <ShoppingBag
                                    size={23}
                                    strokeWidth={1.7}
                                    aria-hidden="true"
                                />

                                {cartCount > 0 && (
                                    <span
                                        key={cartCount}
                                        className="sue-header-cart-count"
                                        aria-hidden="true"
                                    >
                                        {cartCount > 99
                                            ? '99+'
                                            : cartCount}
                                    </span>
                                )}
                            </HeaderIconButton>
                        )}

                        {content.showAccount && (
                            <div
                                ref={accountRef}
                                className="sue-header-account"
                            >
                                <div ref={accountButtonRef}>
                                    <HeaderIconButton
                                        label={
                                            authenticated
                                                ? 'Open customer account'
                                                : 'Open sign-in options'
                                        }
                                        expanded={accountOpen}
                                        controls={accountId}
                                        className={
                                            'sue-header-account-button' +
                                            (
                                                authenticated
                                                    ? ' is-authenticated'
                                                    : ''
                                            )
                                        }
                                        onClick={() =>
                                            togglePanel('account')
                                        }
                                    >
                                        {initializing ? (
                                            <LoaderCircle
                                                size={22}
                                                className="sue-header-spinner"
                                                aria-hidden="true"
                                            />
                                        ) : authenticated ? (
                                            <>
                                                <CustomerAvatar
                                                    customer={customer}
                                                />

                                                <ChevronDown
                                                    size={14}
                                                    className="sue-header-account-chevron"
                                                    aria-hidden="true"
                                                />
                                            </>
                                        ) : (
                                            <UserRound
                                                size={23}
                                                strokeWidth={1.7}
                                                aria-hidden="true"
                                            />
                                        )}
                                    </HeaderIconButton>
                                </div>

                                {accountOpen && (
                                    <div
                                        id={accountId}
                                        className="sue-header-account-dropdown"
                                        role="region"
                                        aria-label="Customer account options"
                                    >
                                        <AccountMenuContent
                                            auth={auth}
                                            customer={customer}
                                            authenticated={authenticated}
                                            initializing={initializing}
                                            content={content}
                                            onNavigate={closePanels}
                                            onLogout={handleLogout}
                                            logoutBusy={logoutBusy}
                                            logoutError={logoutError}
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <div className="sue-v2-navigation-rail">
                    <HeaderNavigation navigation={navigation} />
                </div>
            </header>

            {content.showSearch && (
                <HeaderSearchDialog
                    open={searchOpen}
                    content={content}
                    onClose={closePanels}
                    onSearch={handleSearch}
                />
            )}

            <MobileNavigation
                open={mobileOpen}
                navigation={navigation}
                content={content}
                auth={auth}
                customer={customer}
                authenticated={authenticated}
                initializing={initializing}
                onClose={closePanels}
                onLogout={handleLogout}
                logoutBusy={logoutBusy}
                logoutError={logoutError}
            />
        </>
    )
}