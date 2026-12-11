import {
    lazy,
    Suspense,
} from 'react'

import {
    Link,
    Navigate,
    Outlet,
    Route,
    Routes,
} from 'react-router-dom'

import {
    LoaderCircle,
    BookOpen,
    ArrowLeft,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../hooks/useAuth.js'

import ProtectedRoute from './ProtectedRoute.jsx'

/* =========================================================
   DYNAMIC PAGE DISCOVERY
   ========================================================= */

const pageModules = import.meta.glob(
    '../pages/**/*.jsx'
)

const layoutModules = import.meta.glob(
    '../components/layout/MainLayout.jsx'
)

/* =========================================================
   ROUTE LOADING
   ========================================================= */

function RouteLoading({
    message = 'Loading your page...',
}) {
    return (
        <div
            role="status"
            aria-live="polite"
            style={{
                minHeight: '420px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '1rem',
                padding: '2rem',
                color: '#3b592d',
                background: '#f6f2e9',
                textAlign: 'center',
            }}
        >
            <LoaderCircle
                size={32}
                strokeWidth={1.6}
                aria-hidden="true"
            />

            <p>{message}</p>
        </div>
    )
}

/* =========================================================
   PLACEHOLDER PAGE
   ========================================================= */

function PlaceholderPage({
    title,
    description =
    'This section of SUE is currently being developed.',
}) {
    return (
        <section
            style={{
                minHeight: '480px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '1.25rem',
                padding: '3rem 1.5rem',
                background: '#f6f2e9',
                color: '#1d3523',
                textAlign: 'center',
            }}
        >
            <BookOpen
                size={48}
                strokeWidth={1.4}
                aria-hidden="true"
            />

            <h1>{title}</h1>

            <p>{description}</p>

            <Link
                to="/"
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.85rem 1.25rem',
                    borderRadius: '8px',
                    background: '#3b592d',
                    color: '#ffffff',
                    textDecoration: 'none',
                }}
            >
                <ArrowLeft size={17} />

                Back to Home
            </Link>
        </section>
    )
}

/* =========================================================
   PAGE COMPONENT RESOLVER
   ========================================================= */

function resolvePage(
    path,
    title,
    description
) {
    const loader = pageModules[path]

    if (!loader) {
        return function MissingPage() {
            return (
                <PlaceholderPage
                    title={title}
                    description={description}
                />
            )
        }
    }

    return lazy(loader)
}

/* =========================================================
   MAIN LAYOUT
   ========================================================= */

function FallbackLayout() {
    return (
        <main
            id="main-content"
            tabIndex={-1}
        >
            <Outlet />
        </main>
    )
}

const MainLayout =
    layoutModules[
        '../components/layout/MainLayout.jsx'
    ]
        ? lazy(
            layoutModules[
            '../components/layout/MainLayout.jsx'
            ]
        )
        : FallbackLayout

/* =========================================================
   HOME
   ========================================================= */

const HomePage = resolvePage(
    '../pages/home/HomePage.jsx',
    'Welcome to SUE'
)

/* =========================================================
   BOOKS
   ========================================================= */

const BooksPage = resolvePage(
    '../pages/books/BooksPage.jsx',
    'Our Books'
)

const BookDetailsPage = resolvePage(
    '../pages/books/BookDetailsPage.jsx',
    'Book Details'
)

/* =========================================================
   WELLNESS PROGRAMS
   ========================================================= */

const ProgramsPage = resolvePage(
    '../pages/programs/ProgramsPage.jsx',
    'Wellness Programs'
)

const ProgramDetailsPage = resolvePage(
    '../pages/programs/ProgramDetailsPage.jsx',
    'Program Details'
)

const ProgramRegistrationPage = resolvePage(
    '../pages/programs/ProgramRegistrationPage.jsx',
    'Program Registration'
)

/* =========================================================
   BLOG
   ========================================================= */

const BlogPage = resolvePage(
    '../pages/blog/BlogPage.jsx',
    'SUE Blog'
)

const ArticlePage = resolvePage(
    '../pages/blog/ArticlePage.jsx',
    'Article'
)

/* =========================================================
   ABOUT AND CONTACT
   ========================================================= */

const AboutPage = resolvePage(
    '../pages/about/AboutPage.jsx',
    'About SUE'
)

const ContactPage = resolvePage(
    '../pages/contact/ContactPage.jsx',
    'Contact Us'
)

/* =========================================================
   CART AND CHECKOUT
   ========================================================= */

const CartPage = resolvePage(
    '../pages/cart/CartPage.jsx',
    'Shopping Cart'
)

const CheckoutPage = resolvePage(
    '../pages/checkout/CheckoutPage.jsx',
    'Checkout'
)

const OrderSuccessPage = resolvePage(
    '../pages/checkout/OrderSuccessPage.jsx',
    'Order Confirmation'
)

/* =========================================================
   AUTHENTICATION
   ========================================================= */

const LoginPage = resolvePage(
    '../pages/auth/LoginPage.jsx',
    'Sign In'
)

const RegisterPage = resolvePage(
    '../pages/auth/RegisterPage.jsx',
    'Create an Account'
)

const ForgotPasswordPage = resolvePage(
    '../pages/auth/ForgotPasswordPage.jsx',
    'Forgot Password'
)

const ResetPasswordPage = resolvePage(
    '../pages/auth/ResetPasswordPage.jsx',
    'Reset Password'
)

/* =========================================================
   CUSTOMER ACCOUNT
   ========================================================= */

const AccountPage = resolvePage(
    '../pages/account/AccountPage.jsx',
    'My Account'
)

const OrdersPage = resolvePage(
    '../pages/account/OrdersPage.jsx',
    'My Orders'
)

const OrderDetailsPage = resolvePage(
    '../pages/account/OrderDetailsPage.jsx',
    'Order Details'
)

const MyProgramsPage = resolvePage(
    '../pages/account/MyProgramsPage.jsx',
    'My Programs'
)

/* =========================================================
   INFORMATION PAGES
   ========================================================= */

const FAQPage = resolvePage(
    '../pages/information/FAQPage.jsx',
    'Frequently Asked Questions'
)

const DeliveryReturnsPage = resolvePage(
    '../pages/information/DeliveryReturnsPage.jsx',
    'Delivery and Returns'
)

const PrivacyPolicyPage = resolvePage(
    '../pages/information/PrivacyPolicyPage.jsx',
    'Privacy Policy'
)

const TermsPage = resolvePage(
    '../pages/information/TermsPage.jsx',
    'Terms and Conditions'
)

/* =========================================================
   ERROR PAGES
   ========================================================= */

const SupportPage = resolvePage(
    '../pages/support/SupportPage.jsx',
    'Support Centre'
)

const NotFoundPage = resolvePage(
    '../pages/errors/NotFoundPage.jsx',
    'Page Not Found',
    'The page you are looking for could not be found.'
)

/* =========================================================
   GUEST-ONLY ROUTE
   ========================================================= */

function GuestRoute({
    children,
    redirectTo = '/account',
}) {
    const auth = useOptionalAuth()

    if (auth?.isInitializing) {
        return (
            <RouteLoading
                message="Checking your session..."
            />
        )
    }

    if (
        auth?.authAvailable === true &&
        auth?.isMock !== true &&
        auth?.isAuthenticated === true &&
        auth?.status === 'authenticated' &&
        auth?.customer &&
        !auth?.requiresEmailVerification
    ) {
        return (
            <Navigate
                to={redirectTo}
                replace
            />
        )
    }

    return children ?? <Outlet />
}

/* =========================================================
   APPLICATION ROUTES
   ========================================================= */

import NewsletterConfirmPage from '../pages/newsletter/NewsletterConfirmPage.jsx'
import NewsletterUnsubscribePage from '../pages/newsletter/NewsletterUnsubscribePage.jsx'

export default function AppRoutes() {
    return (
        <Suspense fallback={<RouteLoading />}>

            <Routes>

                <Route element={<MainLayout />}>

                    {/* SUE_NEWSLETTER_PUBLIC_ROUTES_V1 */}

                    <Route
                        path="newsletter/confirm"
                        element={<NewsletterConfirmPage />}
                    />

                    <Route
                        path="newsletter/unsubscribe"
                        element={<NewsletterUnsubscribePage />}
                    />



                    {/* ================================
                        HOME
                    ================================ */}

                    <Route
                        index
                        element={<HomePage />}
                    />

                    {/* ================================
                        BOOKS
                    ================================ */}

                    <Route
                        path="books"
                        element={<BooksPage />}
                    />

                    <Route
                        path="books/:slug"
                        element={<BookDetailsPage />}
                    />

                    {/* ================================
                        WELLNESS PROGRAMS
                    ================================ */}

                    <Route
                        path="programs"
                        element={<ProgramsPage />}
                    />

                    <Route
                        path="programs/:slug"
                        element={<ProgramDetailsPage />}
                    />

                    <Route
                        path="programs/:slug/register"
                        element={
                            <ProgramRegistrationPage />
                        }
                    />

                    {/* ================================
                        BLOG
                    ================================ */}

                    <Route
                        path="blog"
                        element={<BlogPage />}
                    />

                    <Route
                        path="blog/:slug"
                        element={<ArticlePage />}
                    />

                    {/* ================================
                        ABOUT AND CONTACT
                    ================================ */}

                    <Route
                        path="about"
                        element={<AboutPage />}
                    />

                    <Route
                        path="contact"
                        element={<ContactPage />}
                    />

                    {/* ================================
                        SHOPPING CART
                    ================================ */}

                    <Route
                        path="cart"
                        element={<CartPage />}
                    />

                    {/* ================================
                        CHECKOUT
                    ================================ */}

                    <Route
                        path="checkout"
                        element={<CheckoutPage />}
                    />

                    <Route
                        path="checkout/success"
                        element={<OrderSuccessPage />}
                    />

                    {/* ================================
                        GUEST-ONLY AUTHENTICATION
                    ================================ */}

                    <Route
                        path="login"
                        element={<LoginPage />}
                    />

                    <Route
                        path="register"
                        element={
                            <GuestRoute>
                                <RegisterPage />
                            </GuestRoute>
                        }
                    />

                    <Route
                        path="forgot-password"
                        element={
                            <GuestRoute>
                                <ForgotPasswordPage />
                            </GuestRoute>
                        }
                    />

                    {/* ================================
                        PASSWORD RECOVERY

                        Accessible even if a customer
                        already has an active session.
                    ================================ */}

                    <Route
                        path="reset-password"
                        element={<ResetPasswordPage />}
                    />

                    {/* ================================
                        PROTECTED CUSTOMER ACCOUNT
                    ================================ */}

                    <Route
                        path="account"
                        element={
                            <ProtectedRoute>
                                <AccountPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="account/orders"
                        element={
                            <ProtectedRoute>
                                <OrdersPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="account/orders/:orderId"
                        element={
                            <ProtectedRoute>
                                <OrderDetailsPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="account/programs"
                        element={
                            <ProtectedRoute>
                                <MyProgramsPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* ================================
                        INFORMATION PAGES
                    ================================ */}

                    <Route
                        path="faq"
                        element={<FAQPage />}
                    />

                    <Route
                        path="delivery-returns"
                        element={<DeliveryReturnsPage />}
                    />

                    <Route
                        path="privacy-policy"
                        element={<PrivacyPolicyPage />}
                    />

                    <Route
                        path="terms"
                        element={<TermsPage />}
                    />

                    {/* ================================
                        NOT FOUND
                    ================================ */}

                    <Route
                        path="support"
                        element={<SupportPage />}
                    />

                    <Route
                        path="*"
                        element={<NotFoundPage />}
                    />

                </Route>

            </Routes>

        </Suspense>
    )
}