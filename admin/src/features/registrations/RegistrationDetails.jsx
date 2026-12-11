import { useState } from 'react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import RegistrationActions from './RegistrationActions.jsx'
import RegistrationPayments from './RegistrationPayments.jsx'

import { useRegistrationDetails } from './useRegistrations.js'

import {
    formatCount,
    formatMoney,
    formatDate,
    formatLabel,
    errorMessage,
} from './registrations.utils.js'

import './RegistrationDetails.css'

function DetailGroup({ title, fields }) {
    return (
        <section className="reg-detail-group">
            <h2>{title}</h2>

            <dl>
                {fields.map(([label, value]) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value ?? 'Unavailable'}</dd>
                    </div>
                ))}
            </dl>
        </section>
    )
}

export default function RegistrationDetails({
    registrationId,
    onBack,
    onChanged,
}) {
    const resources = useRegistrationDetails(registrationId)

    const [busy, setBusy] = useState(false)
    const [revision, setRevision] = useState(0)

    const registration = resources.details.data

    function refresh() {
        resources.refresh()
        setRevision((value) => value + 1)
        onChanged()
    }

    return (
        <div className="reg-details">
            <div className="reg-inline-actions">
                <Button
                    variant="outline"
                    disabled={busy}
                    onClick={onBack}
                >
                    Back to registrations
                </Button>

                <Button
                    variant="outline"
                    disabled={busy}
                    onClick={refresh}
                >
                    Refresh details
                </Button>
            </div>

            {resources.details.loading && (
                <FeedbackState type="loading" />
            )}

            {resources.details.error && (
                <FeedbackState
                    type="error"
                    title="Registration details unavailable"
                    description={errorMessage(resources.details.error)}
                    onRetry={resources.details.refresh}
                />
            )}

            {registration && (
                <>
                    <header className="reg-detail-heading">
                        <div>
                            <p>Registration details</p>
                            <h1>{registration.registrationNumber}</h1>
                        </div>

                        <StatusBadge status={registration.status} />
                    </header>

                    <div className="reg-detail-grid">
                        <DetailGroup
                            title="Registration information"
                            fields={[
                                ['Registration ID', registration.id],
                                ['Registration number', registration.registrationNumber],
                                ['Registration status', <StatusBadge status={registration.status} />],
                                ['Payment status', <StatusBadge status={registration.paymentStatus} />],
                                ['Amount', formatMoney(registration.amount, registration.currency)],
                                ['Registered at', formatDate(registration.registeredAt)],
                                ['Last updated', formatDate(registration.updatedAt)],
                            ]}
                        />

                        <DetailGroup
                            title="Participant information"
                            fields={[
                                ['Customer ID', registration.customer.id],
                                ['Name', registration.customer.fullName],
                                ['Email', registration.customer.email],
                                ['Account status', <StatusBadge status={registration.customer.status} />],
                            ]}
                        />

                        <DetailGroup
                            title="Program information"
                            fields={[
                                ['Program ID', registration.program.id],
                                ['Program title', registration.program.title],
                                ['Program status', <StatusBadge status={registration.program.status} />],
                                ['Delivery format', formatLabel(registration.program.deliveryFormat)],
                                ['Registration setting', registration.program.registrationOpen ? 'Enabled' : 'Disabled'],
                                ['Start date (EAT)', formatDate(registration.program.startAt)],
                                ['End date (EAT)', formatDate(registration.program.endAt)],
                            ]}
                        />

                        <DetailGroup
                            title="Program capacity"
                            fields={[
                                ['Capacity', registration.capacity?.capacity === null
                                    ? 'Unlimited'
                                    : formatCount(registration.capacity?.capacity)],
                                ['Occupied places', formatCount(registration.capacity?.occupied)],
                                ['Pending', formatCount(registration.capacity?.pending)],
                                ['Confirmed', formatCount(registration.capacity?.confirmed)],
                                ['Completed', formatCount(registration.capacity?.completed)],
                                ['Remaining', registration.capacity?.remaining === null
                                    ? 'Unlimited'
                                    : formatCount(registration.capacity?.remaining)],
                                ['Capacity exceeded', registration.capacity?.isOverCapacity === true
                                    ? 'Yes'
                                    : registration.capacity?.isOverCapacity === false
                                        ? 'No'
                                        : 'Unavailable'],
                            ]}
                        />
                    </div>

                    <RegistrationActions
                        key={`${registrationId}:${revision}`}
                        registration={registration}
                        paymentResource={resources.eligibilityPayments}
                        onChanged={refresh}
                        onBusyChange={setBusy}
                    />

                    <RegistrationPayments
                        key={`${registrationId}:${revision}`}
                        registrationId={registrationId}
                    />
                </>
            )}
        </div>
    )
}
