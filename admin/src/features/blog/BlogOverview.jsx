import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import { count, errorMessage } from './blog.utils.js'
import './BlogOverview.css'

export default function BlogOverview({ resource }) {
    if (resource.error) {
        return (
            <FeedbackState
                type="error"
                title="Blog overview unavailable"
                description={errorMessage(resource.error)}
                onRetry={resource.refresh}
            />
        )
    }

    const articles = resource.data?.articles
    const categories = resource.data?.categories

    const metrics = [
        ['Total articles', articles?.total],
        ['Publicly visible', articles?.publiclyVisible],
        ['Draft articles', articles?.draft],
        ['Scheduled articles', articles?.scheduled],
        ['Archived articles', articles?.archived],
        ['Featured articles', articles?.featured],
        ['Active categories', categories?.active],
        ['Inactive categories', categories?.inactive],
    ]

    return (
        <div className="blog-overview">
            {metrics.map(([label, value]) => (
                <StatCard
                    key={label}
                    label={label}
                    value={count(value)}
                    loading={resource.loading}
                    unavailable={!resource.loading && value === undefined}
                />
            ))}
        </div>
    )
}