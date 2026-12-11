import {
    Route,
    Routes,
} from 'react-router-dom'

import LoginPage from '../features/auth/LoginPage.jsx'
import GuestRoute from '../features/auth/GuestRoute.jsx'
import ProtectedRoute from '../features/auth/ProtectedRoute.jsx'

import AdminLayout from '../layouts/AdminLayout.jsx'
import DashboardPage from '../features/dashboard/DashboardPage.jsx'
import BooksPage from '../features/books/BooksPage.jsx'
import CategoriesPage from '../features/categories/CategoriesPage.jsx'
import InventoryPage from '../features/inventory/InventoryPage.jsx'
import OrdersPage from '../features/orders/OrdersPage.jsx'
import PaymentsPage from '../features/payments/PaymentsPage.jsx'
import CustomersPage from '../features/customers/CustomersPage.jsx'
import ProgramsPage from '../features/programs/ProgramsPage.jsx'
import RegistrationsPage from '../features/registrations/RegistrationsPage.jsx'
import BlogPage from '../features/blog/BlogPage.jsx'
import CouponsPage from '../features/coupons/CouponsPage.jsx'
import SupportPage from '../features/support/SupportPage.jsx'
import NewsletterPage from '../features/newsletter/NewsletterPage.jsx'
import SettingsPage from '../features/settings/SettingsPage.jsx'
import AccountPage from '../features/account/AccountPage.jsx'

import PlaceholderPage from '../components/common/PlaceholderPage.jsx'

import {
    NAVIGATION_ITEMS,
} from '../config/navigation.config.js'

const PAGE_DESCRIPTIONS = Object.freeze({
    dashboard:
        'Monitor your business performance and operational activity.',

    books:
        'Manage the book catalogue, pricing and publication.',

    categories:
        'Manage book categories and catalogue organization.',

    inventory:
        'Manage stock quantities, movements and reservations.',

    orders:
        'Manage customer orders and fulfilment operations.',

    payments:
        'Review payments and supported refund operations.',

    customers:
        'Manage customer accounts and activity.',

    programs:
        'Manage mental health programs and registration availability.',

    registrations:
        'Review and manage program registrations.',

    blog:
        'Manage blog articles and categories.',

    coupons:
        'Manage promotional coupons and discount rules.',

    support:
        'Manage support messages, FAQs and knowledge base articles.',

    newsletter:
        'Manage newsletter subscribers and subscriptions.',

    settings:
        'Manage supported website metadata and delivery settings.',

    account:
        'Manage your administrator profile and password.',
})

export function AppRoutes() {
    return (
        <Routes>
            <Route element={<GuestRoute />}>
                <Route
                    path="/login"
                    element={<LoginPage />}
                />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route element={<AdminLayout />}>
                    {NAVIGATION_ITEMS.map((item) => (
                        <Route
                            key={item.id}
                            path={item.path}
                            element={
                                item.id === 'dashboard' ? (
                                    <DashboardPage />
                                ) : item.id === 'books' ? (
                                    <BooksPage />
                                ) : item.id === 'categories' ? (
                                    <CategoriesPage />
                                ) : item.id === 'inventory' ? (
                                    <InventoryPage />
                                ) : item.id === 'orders' ? (
                                    <OrdersPage />
                                ) : item.id === 'payments' ? (
                                    <PaymentsPage />
                                ) : item.id === 'customers' ? (
                                    <CustomersPage />
                                ) : item.id === 'programs' ? (
                                    <ProgramsPage />
                                ) : item.id === 'registrations' ? (
                                    <RegistrationsPage />
                                ) : item.id === 'blog' ? (
                                    <BlogPage />
                                ) : item.id === 'coupons' ? (
                                    <CouponsPage />
                                ) : item.id === 'support' ? (
                                    <SupportPage />
                                ) : item.id === 'newsletter' ? (
                                    <NewsletterPage />
                                ) : item.id === 'settings' ? (
                                    <SettingsPage />
                                ) : item.id === 'account' ? (
                                    <AccountPage />
                                ) : (
                                    <PlaceholderPage
                                        title={item.label}
                                        description={
                                            PAGE_DESCRIPTIONS[item.id]
                                        }
                                    />
                                )
                            }
                        />
                    ))}

                    <Route
                        path="*"
                        element={
                            <PlaceholderPage
                                title="Page not found"
                                notFound
                            />
                        }
                    />
                </Route>
            </Route>
        </Routes>
    )
}

export default AppRoutes
