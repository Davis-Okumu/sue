import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import { COUPON_STATUSES, titleCase, errorMessage } from './coupons.utils.js'
import './CouponsOverview.css'

export default function CouponsOverview({ resource }) {
    if (resource.loading) {
        return <p role="status">Loading coupon statistics...</p>
    }

    if (resource.error) {
        return (
            <FeedbackState
                type="error"
                title="Statistics unavailable"
                description={errorMessage(resource.error)}
                onRetry={resource.refresh}
                compact
            />
        )
    }

    if (!resource.data) return null

    const data = resource.data

    const cards = [
        ['Total coupons', data.total],
        ...COUPON_STATUSES.map((status) => [
            titleCase(status),
            data.statuses?.[status] ?? 0,
        ]),
        ['Recorded redemptions', data.totalUses],
        ['Associated orders', data.associatedOrders],
    ]

    return (
        <section className="coupon-overview" aria-label="Coupon statistics">
            {cards.map(([label, value]) => (
                <article className="coupon-stat" key={label}>
                    <span>{label}</span>
                    <strong>{value ?? '—'}</strong>
                </article>
            ))}
        </section>
    )
}