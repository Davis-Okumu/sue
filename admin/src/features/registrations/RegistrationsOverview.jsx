import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import {
    formatCount,
    errorMessage,
} from './registrations.utils.js'

import './RegistrationsOverview.css'

export default function RegistrationsOverview({ resource, scoped }) {
    if (resource.loading) {
        return <FeedbackState type="loading" compact />
    }

    if (resource.error) {
        return (
            <FeedbackState
                type="error"
                title="Registration overview unavailable"
                description={errorMessage(resource.error)}
                onRetry={resource.refresh}
            />
        )
    }

    const data = resource.data

    if (!data) return null

    const cards = [
        ['Total registrations', data.total],
        ['Pending', data.registrations?.pending],
        ['Confirmed', data.registrations?.confirmed],
        ['Completed', data.registrations?.completed],
        ['Cancelled', data.registrations?.cancelled],
        ['Free registrations', data.freeRegistrations],
    ]

    return (
        <section className="reg-overview">
            <header>
                <h2>Registration overview</h2>
                <p>
                    {scoped ? 'Selected program' : 'All programs'}.
                    Other directory filters do not affect these totals.
                </p>
            </header>

            <div className="reg-overview-grid">
                {cards.map(([label, value]) => (
                    <StatCard
                        key={label}
                        label={label}
                        value={formatCount(value)}
                    />
                ))}
            </div>

            <div className="reg-overview-payment">
                <span>Unpaid: {formatCount(data.payments?.unpaid)}</span>
                <span>Payment pending: {formatCount(data.payments?.pending)}</span>
                <span>Recorded paid: {formatCount(data.payments?.recordedPaid)}</span>
                <span>Failed: {formatCount(data.payments?.failed)}</span>
                <span>Refunded: {formatCount(data.payments?.refunded)}</span>
            </div>

            <p className="reg-notice">
                Recorded payment statuses do not establish verified live settlement.
            </p>

            {data.capacity && (
                <div className="reg-capacity-summary">
                    <strong>Program occupancy</strong>
                    <span>
                        {formatCount(data.capacity.occupied)} occupied /
                        {' '}
                        {data.capacity.capacity === null
                            ? 'Unlimited'
                            : formatCount(data.capacity.capacity)}
                    </span>
                    <span>
                        Remaining: {data.capacity.remaining === null
                            ? 'Unlimited'
                            : formatCount(data.capacity.remaining)}
                    </span>
                </div>
            )}
        </section>
    )
}
