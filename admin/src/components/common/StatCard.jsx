import {
    TrendingUp,
    TrendingDown,
    Minus,
} from 'lucide-react'

import './StatCard.css'

export default function StatCard({
    label,
    value,
    icon: Icon,
    description,
    trend,
    trendDirection = 'neutral',
    trendTone = 'neutral',
    loading = false,
    unavailable = false,
}) {
    const TrendIcon =
        trendDirection === 'up'
            ? TrendingUp
            : trendDirection === 'down'
                ? TrendingDown
                : Minus

    const tone = ['positive', 'negative', 'neutral']
        .includes(trendTone)
        ? trendTone
        : 'neutral'

    return (
        <section
            className="sue-stat-card"
            aria-busy={loading}
        >
            <div className="sue-stat-top">
                <span className="sue-stat-label">
                    {label}
                </span>

                {Icon && (
                    <span className="sue-stat-icon">
                        <Icon size={19} aria-hidden="true" />
                    </span>
                )}
            </div>

            <div className="sue-stat-value">
                {loading ? (
                    <span
                        className="sue-stat-skeleton"
                        role="status"
                        aria-label="Loading statistic"
                    />
                ) : unavailable ? (
                    'Unavailable'
                ) : (
                    value ?? '—'
                )}
            </div>

            {!loading && !unavailable && trend != null && (
                <span className={`sue-stat-trend ${tone}`}>
                    <TrendIcon size={15} aria-hidden="true" />
                    {trend}
                </span>
            )}

            {description && (
                <p className="sue-stat-description">
                    {description}
                </p>
            )}
        </section>
    )
}
