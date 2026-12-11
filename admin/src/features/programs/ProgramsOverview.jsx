import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import { count } from './programs.utils.js'

import './ProgramsOverview.css'

export default function ProgramsOverview({ resource }) {
    const { data, loading, error, refresh } = resource

    if (error) {
        return (
            <FeedbackState
                type="error"
                title="Program statistics unavailable"
                description={error.message}
                onRetry={refresh}
            />
        )
    }

    const cards = [
        ['Total programs', data?.programs?.total],
        ['Published programs', data?.programs?.published],
        ['Upcoming programs', data?.programs?.comingSoon],
        ['Open registrations', data?.programs?.registrationOpen],
        ['Total registrations', data?.registrations?.total],
        ['Pending registrations', data?.registrations?.pending],
        ['Confirmed registrations', data?.registrations?.confirmed],
        ['Completed registrations', data?.registrations?.completed],
    ]

    return (
        <section
            className="programs-overview"
            aria-label="Program statistics"
        >
            <div className="programs-overview-grid">
                {cards.map(([title, value]) => (
                    <StatCard
                        key={title}
                        label={title}
                        value={count(value)}
                        loading={loading}
                        unavailable={!loading && value == null}
                    />
                ))}
            </div>

            {!loading && data && (
                <div className="programs-overview-summary">
                    <span>Draft: {count(data.programs?.draft)}</span>
                    <span>Featured: {count(data.programs?.featured)}</span>
                    <span>Completed: {count(data.programs?.completed)}</span>
                    <span>Cancelled: {count(data.programs?.cancelled)}</span>
                    <span>Archived: {count(data.programs?.archived)}</span>
                    <span>
                        Cancelled registrations: {
                            count(data.registrations?.cancelled)
                        }
                    </span>
                </div>
            )}
        </section>
    )
}
