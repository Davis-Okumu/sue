import { useState } from 'react'

import {
    ArrowLeft,
    RefreshCw,
    UserRound,
} from 'lucide-react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import CustomerOrders from './CustomerOrders.jsx'
import CustomerPayments from './CustomerPayments.jsx'
import CustomerRegistrations from './CustomerRegistrations.jsx'
import CustomerStatusForm from './CustomerStatusForm.jsx'

import { useCustomerDetails } from './useCustomers.js'

import {
    formatCount,
    formatDate,
} from './customers.utils.js'

import './CustomerDetails.css'

const tabs = [
    ['profile', 'Profile'],
    ['orders', 'Orders'],
    ['payments', 'Payments'],
    ['registrations', 'Program registrations'],
    ['account', 'Account management'],
]

function Field({ label, children }) {
    return (
        <div className="customer-profile-field">
            <dt>{label}</dt>
            <dd>{children ?? 'Not recorded'}</dd>
        </div>
    )
}

function ProfileSection({ title, children }) {
    return (
        <section className="customer-profile-section">
            <h3>{title}</h3>
            <dl className="customer-profile-grid">
                {children}
            </dl>
        </section>
    )
}

function CustomerProfile({ customer }) {
    const stats = customer.statistics
    const security = customer.security
    const consent = customer.legalConsent

    return (
        <div className="customer-profile-content">
            <ProfileSection title="Personal information">
                <Field label="Customer ID">{customer.id}</Field>
                <Field label="First name">{customer.firstName}</Field>
                <Field label="Last name">{customer.lastName}</Field>
                <Field label="Email address">{customer.email}</Field>
                <Field label="Phone number">{customer.phone}</Field>
                <Field label="Account status">
                    <StatusBadge status={customer.status} />
                </Field>
                <Field label="Email verified">
                    {customer.emailVerified === true
                        ? 'Yes'
                        : customer.emailVerified === false
                            ? 'No'
                            : 'Unavailable'}
                </Field>
                <Field label="Email verified at">
                    {formatDate(customer.emailVerifiedAt)}
                </Field>
                <Field label="Registered">
                    {formatDate(customer.createdAt)}
                </Field>
                <Field label="Last updated">
                    {formatDate(customer.updatedAt)}
                </Field>
            </ProfileSection>

            <ProfileSection title="Account security">
                <Field label="Last login">
                    {formatDate(customer.lastLoginAt)}
                </Field>
                <Field label="Failed login attempts">
                    {formatCount(security?.failedLoginAttempts)}
                </Field>
                <Field label="Lock expiration">
                    {formatDate(security?.lockedUntil)}
                </Field>
                <Field label="Account status permits sign-in">
                    {security?.canSignIn === true
                        ? 'Yes'
                        : security?.canSignIn === false
                            ? 'No'
                            : 'Unavailable'}
                </Field>
            </ProfileSection>

            <ProfileSection title="Order statistics">
                <Field label="Total orders">
                    {formatCount(stats?.orders?.total)}
                </Field>
                <Field label="Pending payment">
                    {formatCount(stats?.orders?.pending)}
                </Field>
                <Field label="Delivered">
                    {formatCount(stats?.orders?.delivered)}
                </Field>
                <Field label="Cancelled">
                    {formatCount(stats?.orders?.cancelled)}
                </Field>
            </ProfileSection>

            <ProfileSection title="Program registration statistics">
                <Field label="Total registrations">
                    {formatCount(stats?.registrations?.total)}
                </Field>
                <Field label="Pending">
                    {formatCount(stats?.registrations?.pending)}
                </Field>
                <Field label="Confirmed">
                    {formatCount(stats?.registrations?.confirmed)}
                </Field>
                <Field label="Completed">
                    {formatCount(stats?.registrations?.completed)}
                </Field>
            </ProfileSection>

            <ProfileSection title="Payment statistics">
                <Field label="Payment records">
                    {formatCount(stats?.payments?.total)}
                </Field>
                <Field label="Sandbox records">
                    {formatCount(stats?.payments?.testRecords)}
                </Field>
                <Field label="Verified lifetime spending">
                    Unavailable
                </Field>
            </ProfileSection>

            <ProfileSection title="Legal consent records">
                <Field label="Terms accepted">
                    {formatDate(consent?.termsAcceptedAt)}
                </Field>
                <Field label="Terms version">
                    {consent?.termsVersion}
                </Field>
                <Field label="Privacy policy accepted">
                    {formatDate(consent?.privacyAcceptedAt)}
                </Field>
                <Field label="Privacy policy version">
                    {consent?.privacyPolicyVersion}
                </Field>
            </ProfileSection>
        </div>
    )
}

export default function CustomerDetails({
    customerId,
    onBack,
    onChanged,
}) {
    const [tab, setTab] = useState('profile')
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState(null)

    const resource = useCustomerDetails(customerId)
    const customer = resource.data

    function handleStatusSuccess(result) {
        setNotice(
            result.sessionsInvalidated === true
                ? 'Account status updated. Existing authentication sessions have been invalidated.'
                : 'Account status updated.',
        )

        resource.refresh()
        onChanged?.()
    }

    return (
        <div className="customer-details">
            <div className="customer-details-toolbar">
                <Button
                    variant="outline"
                    icon={ArrowLeft}
                    onClick={onBack}
                    disabled={busy}
                >
                    Back to customers
                </Button>

                <Button
                    variant="outline"
                    icon={RefreshCw}
                    onClick={resource.refresh}
                    disabled={busy || resource.loading}
                >
                    Refresh profile
                </Button>
            </div>

            {notice && (
                <div className="customer-details-success" role="status">
                    {notice}
                </div>
            )}

            {resource.loading ? (
                <FeedbackState
                    type="loading"
                    title="Loading customer profile"
                />
            ) : resource.error ? (
                <FeedbackState
                    type="error"
                    title="Unable to load customer"
                    description={resource.error}
                    onRetry={resource.refresh}
                />
            ) : customer && (
                <>
                    <header className="customer-profile-header">
                        <div className="customer-profile-avatar">
                            <UserRound size={30} aria-hidden="true" />
                        </div>

                        <div className="customer-profile-identity">
                            <h2>{customer.fullName}</h2>
                            <p>{customer.email}</p>
                            <span>Customer #{customer.id}</span>
                        </div>

                        <StatusBadge status={customer.status} />
                    </header>

                    <nav
                        className="customer-details-tabs"
                        aria-label="Customer profile sections"
                    >
                        {tabs.map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                aria-current={tab === value ? 'page' : undefined}
                                className={tab === value ? 'is-active' : ''}
                                disabled={busy}
                                onClick={() => setTab(value)}
                            >
                                {label}
                            </button>
                        ))}
                    </nav>

                    <div className="customer-details-panel">
                        {tab === 'profile' && (
                            <CustomerProfile customer={customer} />
                        )}

                        {tab === 'orders' && (
                            <CustomerOrders customerId={customerId} />
                        )}

                        {tab === 'payments' && (
                            <CustomerPayments customerId={customerId} />
                        )}

                        {tab === 'registrations' && (
                            <CustomerRegistrations customerId={customerId} />
                        )}

                        {tab === 'account' && (
                            <CustomerStatusForm
                                key={`${customer.id}:${customer.status}:${customer.updatedAt}`}
                                customer={customer}
                                onSuccess={handleStatusSuccess}
                                onRefresh={resource.refresh}
                                onBusyChange={setBusy}
                            />
                        )}
                    </div>
                </>
            )}
        </div>
    )
}